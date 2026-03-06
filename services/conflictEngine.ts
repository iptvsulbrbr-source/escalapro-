
import { Employee, DailyStatus, ConflictCheckResult } from '../types';

/**
 * Verifica se uma troca é válida e detecta potenciais problemas.
 */
export const checkSwapConflicts = (
  requester: Employee,
  target: Employee,
  requesterStatus: DailyStatus,
  targetStatus: DailyStatus
): ConflictCheckResult => {
  const messages: string[] = [];
  let severity: 'INFO' | 'WARNING' | 'ERROR' = 'INFO';
  let hasConflict = false;

  const isSameDay = requesterStatus.date === targetStatus.date;

  // 1. Bloqueio Absoluto: Ausências
  if (requesterStatus.type === 'VACATION' || requesterStatus.type === 'ABSENCE') {
    messages.push(`${requester.name} está de ${requesterStatus.description} na data selecionada.`);
    hasConflict = true;
    severity = 'ERROR';
  }
  if (targetStatus.type === 'VACATION' || targetStatus.type === 'ABSENCE') {
    messages.push(`${target.name} está de ${targetStatus.description} na data selecionada.`);
    hasConflict = true;
    severity = 'ERROR';
  }

  // Se já tiver erro fatal, retorna
  if (severity === 'ERROR') {
    return { hasConflict, messages, severity };
  }

  // 2. Alertas de Lógica
  
  // Troca inútil (Ambos de folga ou ambos trabalhando no mesmo horário)
  // Só é inútil se for no MESMO dia ou se as condições forem idênticas
  if (isSameDay) {
    if (requesterStatus.type === 'OFF' && targetStatus.type === 'OFF') {
      messages.push("Ambos estão de folga no mesmo dia. A troca não terá efeito prático.");
      severity = 'WARNING';
      hasConflict = true;
    }

    if (requesterStatus.type === 'WORK' && targetStatus.type === 'WORK') {
      if (requesterStatus.shiftCode === targetStatus.shiftCode) {
         messages.push("Ambos já trabalham no mesmo turno. Troca redundante.");
         severity = 'WARNING';
      } else {
         messages.push(`Troca de turnos (Mesmo dia): ${requesterStatus.shiftCode} <-> ${targetStatus.shiftCode}`);
      }
    }
  } else {
    // Dias Diferentes
    if (requesterStatus.type === 'OFF' && targetStatus.type === 'OFF') {
      messages.push("Trocando folga por folga. Sem impacto operacional.");
      severity = 'INFO';
    }
    messages.push(`Troca Cruzada: ${requester.name} assume dia ${targetStatus.date.split('-').reverse().slice(0,2).join('/')} e ${target.name} assume dia ${requesterStatus.date.split('-').reverse().slice(0,2).join('/')}.`);
  }

  // Troca Padrão (Um trabalha, outro folga)
  if (requesterStatus.type !== targetStatus.type) {
    const worker = requesterStatus.type === 'WORK' ? requester : target;
    const offer = requesterStatus.type === 'OFF' ? requester : target;
    // Se datas diferentes, a mensagem é mais complexa, simplificamos:
    if (isSameDay) {
      messages.push(`${offer.name} cobrirá a folga de ${worker.name}.`);
    }
  }

  return { hasConflict, messages, severity };
};
