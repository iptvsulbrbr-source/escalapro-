
import CryptoJS from 'crypto-js';

const SECRET_KEY = 'ESCALA_PRO_PLUS_SUPER_SECRET_KEY_V1'; // Em produção, usar env var
const LICENSE_PREFIX = 'PRO';

/**
 * Criptografa dados usando AES-256 (Padrão Militar)
 */
export const encryptData = (data: any): string => {
  try {
    const jsonStr = JSON.stringify(data);
    return CryptoJS.AES.encrypt(jsonStr, SECRET_KEY).toString();
  } catch (e) {
    console.error("Erro na criptografia", e);
    return '';
  }
};

/**
 * Descriptografa dados
 */
export const decryptData = (cipherText: string): any => {
  try {
    const bytes = CryptoJS.AES.decrypt(cipherText, SECRET_KEY);
    const decryptedStr = bytes.toString(CryptoJS.enc.Utf8);
    return JSON.parse(decryptedStr);
  } catch (e) {
    console.error("Erro na descriptografia (Chave inválida ou corrompida)", e);
    return null;
  }
};

/**
 * Gera uma chave bruta real (para uso interno/copiar completo)
 * @param type 'ANNUAL' | 'LIFETIME' | 'TRIAL'
 */
export const generateRawLicenseToken = (type: 'ANNUAL' | 'LIFETIME' | 'TRIAL' = 'LIFETIME'): string => {
  const payload = {
    created: Date.now(),
    type: type,
    magic: 'ESCALA_V1',
    validityWindow: 30 * 60 * 1000 // 30 minutos para ativar
  };
  return CryptoJS.AES.encrypt(JSON.stringify(payload), SECRET_KEY).toString();
}

/**
 * Decodifica o payload da chave (sem validar o tempo de ativação, apenas conteúdo)
 */
export const decodeLicenseKey = (token: string): { type: 'ANNUAL'|'LIFETIME'|'TRIAL', created: number } | null => {
  try {
    const data = JSON.parse(CryptoJS.AES.decrypt(token, SECRET_KEY).toString(CryptoJS.enc.Utf8));
    if (data.magic !== 'ESCALA_V1') return null;
    return { type: data.type, created: data.created };
  } catch (e) {
    return null;
  }
}

/**
 * Valida uma chave de licença para ATIVAÇÃO (checa janela de 30min)
 */
export const validateLicenseKey = (token: string): boolean => {
  try {
    const data = JSON.parse(CryptoJS.AES.decrypt(token, SECRET_KEY).toString(CryptoJS.enc.Utf8));
    
    if (data.magic !== 'ESCALA_V1') return false;

    const now = Date.now();
    const diff = now - data.created;
    
    // Regra: Ativação apenas dentro de 30 minutos após geração
    const THIRTY_MINUTES = 30 * 60 * 1000;
    
    if (diff > THIRTY_MINUTES) {
      console.warn("Chave expirada para ativação.");
      return false;
    }

    return true;
  } catch (e) {
    return false;
  }
};
