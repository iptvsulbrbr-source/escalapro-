
import { GoogleGenAI, Chat, Modality } from "@google/genai";
import { getEmployees, getShiftRules, getWorkShifts, getDayTypes, getExchanges, getDepartments } from './storage';
import { calculateDayStatus } from './scheduleEngine';

const apiKey = process.env.API_KEY || '';

// Inicialização segura
export const aiClient = apiKey ? new GoogleGenAI({ apiKey }) : null;

export const GEMINI_MODELS = {
  FLASH: 'gemini-3-flash-preview', // Rápido para chat
  PRO: 'gemini-3-pro-preview', // Raciocínio complexo
  IMAGE: 'gemini-2.5-flash-image',
  TTS: 'gemini-2.5-flash-preview-tts'
};

let chatSession: Chat | null = null;
let audioContext: AudioContext | null = null;

/**
 * Constrói o contexto atual da escala para a IA.
 * Calcula os próximos 7 dias para todos os funcionários e formata como texto.
 * Isso resolve o problema de a IA não saber calcular datas/ciclos.
 */
const buildWFMContext = (): string => {
  const employees = getEmployees();
  const rules = getShiftRules();
  const shifts = getWorkShifts();
  const dayTypes = getDayTypes();
  const exchanges = getExchanges();
  const departments = getDepartments();

  const today = new Date();
  const next7Days: string[] = [];

  // Gera datas dos próximos 7 dias
  for (let i = 0; i < 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() + i);
    next7Days.push(d.toISOString().split('T')[0]);
  }

  let contextText = `DATA DE HOJE: ${today.toLocaleDateString('pt-BR')}\n\n`;
  
  contextText += "DADOS DA EQUIPE E ESCALA (PRÓXIMOS 7 DIAS):\n";

  employees.forEach(emp => {
    const deptName = departments.find(d => d.id === emp.departmentId)?.name || 'Geral';
    contextText += `- ${emp.name} (${emp.role} - ${deptName}):\n`;
    
    next7Days.forEach(dateStr => {
      const status = calculateDayStatus(
        dateStr, 
        emp.scheduleConfig, 
        emp.absences, 
        rules, 
        shifts, 
        dayTypes, 
        exchanges, 
        emp.id
      );

      const friendlyDate = new Date(dateStr).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' });
      const statusDesc = status.type === 'WORK' 
        ? `Trabalha (${status.shiftTime || status.shiftCode})` 
        : status.description.toUpperCase(); // FOLGA, FÉRIAS

      contextText += `   [${friendlyDate}]: ${statusDesc}\n`;
    });
    contextText += "\n";
  });

  return contextText;
};

/**
 * Inicializa ou recupera a sessão de chat.
 * Se for nova, injeta o contexto do sistema.
 */
const getChatSession = async (): Promise<Chat> => {
  if (!aiClient) throw new Error("API Key ausente.");

  if (!chatSession) {
    const wfmContext = buildWFMContext();
    
    chatSession = aiClient.chats.create({
      model: GEMINI_MODELS.FLASH,
      config: {
        systemInstruction: `
          Você é o Copilot do "Escala Pro+", um assistente especialista em Gestão de Força de Trabalho (WFM).
          
          SEUS OBJETIVOS:
          1. Responder perguntas sobre quem trabalha ou folga em dias específicos.
          2. Identificar conflitos ou falta de cobertura (ex: "tem alguém no turno da manhã domingo?").
          3. Sugerir substitutos baseados em quem está de folga (mas não de férias).
          
          REGRAS DE RESPOSTA:
          - Seja conciso e direto. Use formatação Markdown (negrito, listas).
          - Baseie-se ESTRITAMENTE nos dados fornecidos no contexto.
          - Se não souber, diga que precisa verificar na matriz.
          - Use emojis para tornar a resposta amigável (📅, ✅, ⚠️).
          
          CONTEXTO DE DADOS ATUALIZADO:
          ${wfmContext}
        `,
        temperature: 0.4, // Baixa criatividade para ser preciso nos dados
      },
    });
  }
  return chatSession;
};

/**
 * Envia mensagem para o Copilot.
 */
export const sendMessageToCopilot = async (message: string): Promise<string> => {
  try {
    const chat = await getChatSession();
    const result = await chat.sendMessage({ message });
    return result.text || "Sem resposta.";
  } catch (error) {
    console.error("Erro no Chat Copilot:", error);
    return "Desculpe, tive um erro ao processar sua solicitação. Tente novamente.";
  }
};

/**
 * Reseta a sessão (útil se os dados mudarem muito e precisarmos reconstruir o contexto).
 */
export const resetCopilotSession = () => {
  chatSession = null;
};

/**
 * Gera um avatar usando o modelo Gemini Image.
 */
export const generateAvatarAI = async (role: string, genderContext: string = 'neutral'): Promise<string | null> => {
  if (!aiClient) return null;

  try {
    const prompt = `A professional, friendly 3D avatar headshot of a ${role} (${genderContext}), minimalist style, flat color background, soft lighting, high quality, pixar style character design.`;

    const response = await aiClient.models.generateContent({
      model: GEMINI_MODELS.IMAGE,
      contents: {
        parts: [{ text: prompt }]
      }
    });

    if (response.candidates && response.candidates[0].content.parts) {
      for (const part of response.candidates[0].content.parts) {
        if (part.inlineData) {
           return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
        }
      }
    }
    return null;
  } catch (error) {
    console.error("Erro ao gerar Avatar:", error);
    throw error;
  }
};

// --- AUDIO HELPERS ---

function decodeBase64(base64: string) {
  const binaryString = atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

async function decodeAudioData(
  data: Uint8Array,
  ctx: AudioContext,
  sampleRate: number,
  numChannels: number,
): Promise<AudioBuffer> {
  const dataInt16 = new Int16Array(data.buffer);
  const frameCount = dataInt16.length / numChannels;
  const buffer = ctx.createBuffer(numChannels, frameCount, sampleRate);

  for (let channel = 0; channel < numChannels; channel++) {
    const channelData = buffer.getChannelData(channel);
    for (let i = 0; i < frameCount; i++) {
      channelData[i] = dataInt16[i * numChannels + channel] / 32768.0;
    }
  }
  return buffer;
}

/**
 * Gera e reproduz áudio (TTS) a partir de um texto usando Gemini.
 */
export const speakText = async (text: string): Promise<void> => {
  if (!aiClient) throw new Error("API Key ausente.");

  try {
    // 1. Gera o áudio
    const response = await aiClient.models.generateContent({
      model: GEMINI_MODELS.TTS,
      contents: [{ parts: [{ text }] }],
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' }, // Voz feminina calma
          },
        },
      },
    });

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) throw new Error("Áudio não gerado.");

    // 2. Prepara o contexto de áudio
    if (!audioContext) {
      audioContext = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
    }

    if (audioContext.state === 'suspended') {
      await audioContext.resume();
    }

    // 3. Decodifica e Toca
    const audioBytes = decodeBase64(base64Audio);
    const audioBuffer = await decodeAudioData(audioBytes, audioContext, 24000, 1);
    
    const source = audioContext.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(audioContext.destination);
    source.start();

  } catch (error) {
    console.error("Erro no TTS:", error);
    throw error;
  }
};
