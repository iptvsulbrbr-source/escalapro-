
import React, { useState, useEffect } from 'react';
import { Employee, ShiftRule, WorkShift, DayType, ShiftExchange, DailyStatus } from '../types';
import { getEmployees, getShiftRules, getWorkShifts, getDayTypes, getExchanges, saveExchanges, getLicense } from '../services/storage';
import { calculateDayStatus } from '../services/scheduleEngine';
import { checkSwapConflicts } from '../services/conflictEngine';
import { LockOverlay } from '../components/LockOverlay';
import { useDialog } from '../contexts/DialogContext';

export const SwapView: React.FC = () => {
  const isPro = getLicense().isActive;
  const dialog = useDialog();

  // Data State
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rules, setRules] = useState<ShiftRule[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [dayTypes, setDayTypes] = useState<DayType[]>([]);
  const [exchanges, setExchanges] = useState<ShiftExchange[]>([]);

  // Form State
  const [requesterId, setRequesterId] = useState('');
  const [targetId, setTargetId] = useState('');
  
  // Dates
  const [swapMode, setSwapMode] = useState<'SAME_DAY' | 'DIFFERENT_DAYS'>('SAME_DAY');
  const [dateA, setDateA] = useState(new Date().toISOString().split('T')[0]);
  const [dateB, setDateB] = useState(new Date().toISOString().split('T')[0]); 
  
  // Derived Simulation State
  const [requesterStatus, setRequesterStatus] = useState<DailyStatus | null>(null);
  const [targetStatus, setTargetStatus] = useState<DailyStatus | null>(null);
  const [conflictCheck, setConflictCheck] = useState<any>(null);

  useEffect(() => {
    setEmployees(getEmployees());
    setRules(getShiftRules());
    setShifts(getWorkShifts());
    setDayTypes(getDayTypes());
    setExchanges(getExchanges());
  }, []);

  // Simulator
  useEffect(() => {
    const effectiveDateA = dateA;
    const effectiveDateB = swapMode === 'SAME_DAY' ? dateA : dateB;

    if (requesterId && targetId && effectiveDateA && effectiveDateB) {
      const req = employees.find(e => e.id === requesterId);
      const tgt = employees.find(e => e.id === targetId);

      if (req && tgt) {
        // Calculate CURRENT status (Before Swap)
        // IMPORTANTE: Passamos 'employees' para que o cálculo base de possíveis trocas anteriores funcione,
        // mas aqui estamos simulando o status ATUAL (Pré-Troca).
        const statReq = calculateDayStatus(effectiveDateA, req.scheduleConfig, req.absences, rules, shifts, dayTypes, exchanges, req.id, [], employees);
        const statTgt = calculateDayStatus(effectiveDateB, tgt.scheduleConfig, tgt.absences, rules, shifts, dayTypes, exchanges, tgt.id, [], employees);

        setRequesterStatus(statReq);
        setTargetStatus(statTgt);

        // Check Conflicts
        const conflict = checkSwapConflicts(req, tgt, statReq, statTgt);
        setConflictCheck(conflict);
      }
    } else {
      setRequesterStatus(null);
      setTargetStatus(null);
      setConflictCheck(null);
    }
  }, [requesterId, targetId, dateA, dateB, swapMode, employees, rules, shifts, dayTypes, exchanges]);

  const handleCreateSwap = () => {
    if (!requesterId || !targetId || !dateA) return;
    if (swapMode === 'DIFFERENT_DAYS' && !dateB) return;

    if (requesterId === targetId) {
      alert("Selecione colaboradores diferentes.");
      return;
    }
    if (conflictCheck?.severity === 'ERROR') {
      alert("Resolva os conflitos bloqueantes antes de prosseguir.");
      return;
    }

    const newSwap: ShiftExchange = {
      id: crypto.randomUUID(),
      date: dateA,
      targetDate: swapMode === 'DIFFERENT_DAYS' ? dateB : undefined,
      requesterId,
      targetId,
      status: 'APPROVED', 
      createdAt: new Date().toISOString()
    };

    const updated = [...exchanges, newSwap];
    setExchanges(updated);
    saveExchanges(updated);
    
    setTargetId('');
    alert("Troca realizada com sucesso!");
  };

  const handleDeleteSwap = async (id: string) => {
    if(await dialog.confirm("Cancelar esta troca?")) {
      const updated = exchanges.filter(e => e.id !== id);
      setExchanges(updated);
      saveExchanges(updated);
    }
  };

  const getEmpName = (id: string) => employees.find(e => e.id === id)?.name || 'Desconhecido';
  const formatDate = (d: string) => {
    const p = d.split('-');
    return `${p[2]}/${p[1]}`;
  }

  // Visual Card for Status
  const StatusCard = ({ status, empName, dateLabel }: { status: DailyStatus, empName: string, dateLabel?: string }) => (
    <div className={`p-4 rounded-lg border ${status.type === 'WORK' ? 'bg-blue-50 border-blue-200' : 'bg-slate-50 border-slate-200'}`}>
       <div className="flex justify-between items-center mb-1">
         <p className="text-xs text-slate-500 font-bold uppercase">{empName}</p>
         {dateLabel && <span className="text-[10px] bg-white px-1 rounded border border-slate-100 text-slate-400">{dateLabel}</span>}
       </div>
       <div className="flex items-center gap-2">
         {/* Mostra a cor do turno ou cinza para folga */}
         <div className={`w-3 h-3 rounded-full ${status.color.startsWith('#') ? '' : status.color.split(' ')[0]}`} style={status.color.startsWith('#') ? {backgroundColor: status.color} : {}}></div>
         <span className="font-bold text-slate-800">{status.description}</span>
       </div>
       {status.shiftTime && <p className="text-xs text-slate-500 mt-1">{status.shiftTime}</p>}
       {status.shiftCode && <p className="text-[10px] text-blue-600 font-mono font-bold mt-1">Sigla: {status.shiftCode}</p>}
    </div>
  );

  return (
    <div className="flex h-full animate-fade-in">
       
       {/* Left: History */}
       <div className="w-80 bg-white border-r border-slate-200 flex flex-col z-10">
          <div className="p-4 border-b border-slate-100 bg-slate-50">
             <h2 className="font-bold text-slate-800 flex items-center gap-2">
               <i className="fa-solid fa-right-left text-blue-600"></i> Histórico de Trocas
             </h2>
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-2">
             {exchanges.length === 0 && (
               <p className="text-center text-slate-400 text-sm mt-10">Nenhuma troca registrada.</p>
             )}
             {exchanges.slice().reverse().map(ex => {
               const isMulti = !!ex.targetDate && ex.targetDate !== ex.date;
               return (
                 <div key={ex.id} className="relative">
                    <LockOverlay isPro={isPro} message="Exclusão bloqueada no modo Free">
                      <div className="bg-white p-3 rounded-lg border border-slate-200 shadow-sm text-sm relative group">
                          <button 
                            onClick={() => isPro && handleDeleteSwap(ex.id)}
                            className="absolute top-2 right-2 text-slate-300 hover:text-red-500 hidden group-hover:block"
                          >
                            <i className="fa-solid fa-times"></i>
                          </button>
                          <div className="flex justify-between items-center mb-2">
                            <span className="font-bold bg-slate-100 px-2 py-0.5 rounded text-slate-600 text-xs flex items-center gap-1">
                              {formatDate(ex.date)}
                              {isMulti && <><i className="fa-solid fa-arrow-right text-[8px]"></i> {formatDate(ex.targetDate!)}</>}
                            </span>
                            <span className="text-[10px] text-green-600 font-bold border border-green-200 px-1 rounded bg-green-50">APROVADA</span>
                          </div>
                          <div className="flex items-center justify-between text-slate-700">
                            <span className="truncate max-w-[80px]">{getEmpName(ex.requesterId)}</span>
                            <i className="fa-solid fa-arrow-right-arrow-left text-slate-300 text-xs"></i>
                            <span className="truncate max-w-[80px] text-right">{getEmpName(ex.targetId)}</span>
                          </div>
                      </div>
                    </LockOverlay>
                 </div>
               );
             })}
          </div>
       </div>

       {/* Right: Work Area */}
       <div className="flex-1 bg-slate-50/50 p-8 overflow-y-auto">
          <div className="max-w-3xl mx-auto space-y-8">
             
             <div>
               <h2 className="text-2xl font-bold text-slate-800">Nova Permuta</h2>
               <p className="text-slate-500">Troca de turnos ou cobertura de folgas.</p>
             </div>

             {/* Form Card */}
             <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm transition-all">
                
                {/* Swap Mode Toggle */}
                <div className="flex justify-center mb-6">
                   <div className="bg-slate-100 p-1 rounded-lg flex items-stretch h-10">
                      <button 
                        onClick={() => setSwapMode('SAME_DAY')}
                        className={`px-4 text-xs font-bold rounded-md transition-all flex items-center ${swapMode === 'SAME_DAY' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}
                      >
                        Mesmo Dia
                      </button>
                      <button 
                        onClick={() => setSwapMode('DIFFERENT_DAYS')}
                        className={`h-full px-4 text-xs font-bold rounded-md transition-all flex items-center ${swapMode === 'DIFFERENT_DAYS' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-500'}`}
                      >
                        Dias Diferentes
                        {!isPro && <i className="fa-solid fa-lock text-[10px] ml-2 text-amber-500"></i>}
                      </button>
                   </div>
                </div>

                <div className="relative">
                  <LockOverlay 
                    isPro={isPro || swapMode === 'SAME_DAY'} 
                    message="Recurso Premium: Troca em dias diferentes"
                    blurAmount="blur-sm"
                  >
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                       {/* Column A */}
                       <div className="space-y-4 p-4 rounded-lg bg-blue-50/30 border border-blue-100">
                          <h4 className="text-xs font-bold text-blue-400 uppercase">Colaborador A</h4>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Nome</label>
                            <select 
                              value={requesterId}
                              onChange={e => setRequesterId(e.target.value)}
                              className="w-full px-3 py-2 border rounded-lg bg-white"
                            >
                              <option value="">Selecione...</option>
                              {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                            <input 
                              type="date" 
                              value={dateA} 
                              onChange={e => setDateA(e.target.value)}
                              className="w-full px-3 py-2 border rounded-lg text-slate-600 bg-white"
                            />
                          </div>
                       </div>

                       {/* Column B */}
                       <div className="space-y-4 p-4 rounded-lg bg-amber-50/30 border border-amber-100">
                          <h4 className="text-xs font-bold text-amber-500 uppercase">Colaborador B</h4>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Nome</label>
                            <select 
                              value={targetId}
                              onChange={e => setTargetId(e.target.value)}
                              className="w-full px-3 py-2 border rounded-lg bg-white"
                            >
                              <option value="">Selecione...</option>
                              {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-600 mb-1">Data</label>
                            <input 
                              type="date" 
                              value={swapMode === 'SAME_DAY' ? dateA : dateB} 
                              onChange={e => setDateB(e.target.value)}
                              disabled={swapMode === 'SAME_DAY'}
                              className={`w-full px-3 py-2 border rounded-lg text-slate-600 ${swapMode === 'SAME_DAY' ? 'bg-slate-100 opacity-70 cursor-not-allowed' : 'bg-white'}`}
                            />
                          </div>
                       </div>
                    </div>
                  </LockOverlay>
                </div>

                {/* Simulator Area */}
                {(isPro || swapMode === 'SAME_DAY') && (requesterStatus && targetStatus) && (
                   <div className="animate-fade-in border-t border-slate-100 pt-6">
                      <h3 className="font-bold text-slate-700 mb-4 text-sm uppercase tracking-wider">Simulação do Cenário Atual (Pré-Troca)</h3>
                      
                      <div className="grid grid-cols-2 gap-4 mb-6">
                         <StatusCard 
                            status={requesterStatus} 
                            empName="Colaborador A" 
                            dateLabel={formatDate(dateA)}
                         />
                         <StatusCard 
                            status={targetStatus} 
                            empName="Colaborador B" 
                            dateLabel={formatDate(swapMode === 'SAME_DAY' ? dateA : dateB)}
                         />
                      </div>

                      {conflictCheck && conflictCheck.hasConflict && (
                         <div className={`p-4 rounded-lg mb-6 flex gap-3 items-start
                            ${conflictCheck.severity === 'ERROR' ? 'bg-red-50 border border-red-200 text-red-700' : 
                              conflictCheck.severity === 'WARNING' ? 'bg-amber-50 border border-amber-200 text-amber-700' :
                              'bg-blue-50 border border-blue-200 text-blue-700'}
                         `}>
                            <i className={`fa-solid mt-1 ${conflictCheck.severity === 'ERROR' ? 'fa-ban' : 'fa-triangle-exclamation'}`}></i>
                            <div>
                               <h4 className="font-bold text-sm">Atenção</h4>
                               <ul className="list-disc list-inside text-sm opacity-90">
                                  {conflictCheck.messages.map((m: string, i: number) => (
                                    <li key={i}>{m}</li>
                                  ))}
                               </ul>
                            </div>
                         </div>
                      )}

                      {!conflictCheck?.hasConflict && (
                         <div className="p-4 rounded-lg bg-green-50 border border-green-200 text-green-700 mb-6 flex gap-3 items-center">
                            <i className="fa-solid fa-check-circle text-lg"></i>
                            <span className="font-bold text-sm">Troca Válida! Nenhum conflito detectado.</span>
                         </div>
                      )}

                      <button 
                        onClick={handleCreateSwap}
                        disabled={conflictCheck?.severity === 'ERROR'}
                        className={`w-full py-3 rounded-lg font-bold text-white shadow-md transition-all
                           ${conflictCheck?.severity === 'ERROR' ? 'bg-slate-300 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-700 hover:shadow-lg'}
                        `}
                      >
                        Confirmar Troca
                      </button>
                   </div>
                )}
             </div>
          </div>
       </div>
    </div>
  );
};
