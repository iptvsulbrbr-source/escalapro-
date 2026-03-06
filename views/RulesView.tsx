
import React, { useState, useEffect } from 'react';
import { DayType, WorkShift, ShiftRule } from '../types';
import { 
  getDayTypes, saveDayTypes, 
  getWorkShifts, saveWorkShifts, 
  getShiftRules, saveShiftRules,
  getLicense
} from '../services/storage';
import { LockOverlay } from '../components/LockOverlay';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 backdrop-blur-sm animate-fade-in p-0 md:p-4">
      <div className="bg-white w-full md:max-w-md rounded-t-2xl md:rounded-xl shadow-2xl p-5 md:p-6 transform transition-all max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-3 sticky top-0 bg-white z-10">
          <h3 className="text-lg font-bold text-slate-800">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center bg-slate-100 rounded-full text-slate-400 hover:text-red-500 transition-colors">
            <i className="fa-solid fa-times text-sm"></i>
          </button>
        </div>
        <div className="pb-4">
           {children}
        </div>
      </div>
    </div>
  );
};

export const RulesView: React.FC = () => {
  const isPro = getLicense().isActive;
  const [activeTab, setActiveTab] = useState<'tags' | 'shifts' | 'rules'>('rules');
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Data State
  const [dayTypes, setDayTypes] = useState<DayType[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [rules, setRules] = useState<ShiftRule[]>([]);

  // Form States
  const [formType, setFormType] = useState<Partial<DayType>>({ name: '', code: '', color: 'bg-blue-500', isOffDay: false });
  const [formShift, setFormShift] = useState<Partial<WorkShift>>({ 
    name: '', code: '', startTime: '08:00', endTime: '17:00', 
    breakStartTime: '12:00', breakDuration: 60,
    backgroundColor: '#3b82f6', textColor: '#ffffff' 
  });
  const [formRule, setFormRule] = useState<Partial<ShiftRule>>({ 
    name: '', 
    workDays: 5, 
    offDays: 1,
    rotationEnabled: false,
    rotationHours: 0,
    rotationTrigger: 'AFTER_CYCLE',
    rotationDay: 1,
    blockedWeekDays: [], 
    fallbackPattern: [1] 
  });
  
  const colors = [
    { label: 'Azul', value: 'bg-blue-500' },
    { label: 'Cinza', value: 'bg-slate-300' },
    { label: 'Verde', value: 'bg-green-500' },
    { label: 'Laranja', value: 'bg-orange-400' },
    { label: 'Vermelho', value: 'bg-red-400' },
    { label: 'Roxo', value: 'bg-purple-500' },
    { label: 'Amarelo', value: 'bg-yellow-400' },
    { label: 'Ciano', value: 'bg-cyan-400' },
    { label: 'Esmeralda', value: 'bg-emerald-500' },
  ];

  useEffect(() => {
    setDayTypes(getDayTypes());
    setShifts(getWorkShifts());
    setRules(getShiftRules());
  }, []);

  const DEFAULT_RULE_IDS = ['1', '2', '3', '4', '5', '6'];
  const customRulesCount = rules.filter(r => !DEFAULT_RULE_IDS.includes(r.id)).length;
  const isRuleLimitReached = !isPro && customRulesCount >= 2;

  const resetForms = () => {
    setFormShift({ 
      name: '', code: '', startTime: '08:00', endTime: '17:00', 
      breakStartTime: '', breakDuration: 60,
      backgroundColor: '#3b82f6', textColor: '#ffffff' 
    });
    setFormType({ name: '', code: '', color: 'bg-blue-500', isOffDay: false });
    setFormRule({ 
      name: '', workDays: 5, offDays: 1, 
      rotationEnabled: false, rotationHours: 0, rotationTrigger: 'AFTER_CYCLE', rotationDay: 1,
      blockedWeekDays: [], fallbackPattern: [1]
    });
  };

  const handleOpenCreate = () => {
    resetForms();
    if (activeTab === 'rules') {
       setFormRule({ 
        name: '', workDays: 5, offDays: 1, 
        rotationEnabled: false, rotationHours: 8, rotationTrigger: 'AFTER_CYCLE', rotationDay: 1,
        blockedWeekDays: [], fallbackPattern: [1]
      });
    } 
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: any, type: 'rules' | 'shifts' | 'tags') => {
    if (type === 'rules') {
      setFormRule({ 
        ...item,
        rotationEnabled: item.rotationEnabled ?? false,
        rotationHours: item.rotationHours ?? 8,
        rotationTrigger: item.rotationTrigger ?? 'AFTER_CYCLE',
        rotationDay: item.rotationDay ?? 1,
        blockedWeekDays: item.blockedWeekDays ?? [],
        fallbackPattern: item.fallbackPattern ?? [1]
      });
    } else if (type === 'shifts') {
      setFormShift({ 
        ...item,
        breakStartTime: item.breakStartTime || '',
        breakDuration: item.breakDuration || 60,
        backgroundColor: item.backgroundColor || '#3b82f6',
        textColor: item.textColor || '#ffffff'
      });
    } else {
      setFormType({ ...item });
      setFormShift({ name: '', code: '', startTime: '', endTime: '', backgroundColor: '', textColor: '' }); 
    }
    setIsModalOpen(true);
  };

  const handleSaveType = () => {
    if(!formType.name) return;
    let updated: DayType[];
    if (formType.id) {
      updated = dayTypes.map(d => d.id === formType.id ? { ...formType } as DayType : d);
    } else {
      const newType = { ...formType, id: crypto.randomUUID() } as DayType;
      updated = [...dayTypes, newType];
    }
    setDayTypes(updated);
    saveDayTypes(updated);
    setIsModalOpen(false);
  };

  const handleSaveShift = () => {
    if(!formShift.name) return;
    let updated: WorkShift[];
    if (formShift.id) {
      updated = shifts.map(s => s.id === formShift.id ? { ...formShift } as WorkShift : s);
    } else {
      const newShift = { ...formShift, id: crypto.randomUUID() } as WorkShift;
      updated = [...shifts, newShift];
    }
    setShifts(updated);
    saveWorkShifts(updated);
    setIsModalOpen(false);
  };

  const handleSaveRule = () => {
    if(!formRule.name) return;
    const ruleToSave = { ...formRule, fallbackPattern: [1] };
    let updated: ShiftRule[];
    if (formRule.id) {
      updated = rules.map(r => r.id === formRule.id ? { ...ruleToSave } as ShiftRule : r);
    } else {
      const newRule = { ...ruleToSave, id: crypto.randomUUID() } as ShiftRule;
      updated = [...rules, newRule];
    }
    setRules(updated);
    saveShiftRules(updated);
    setIsModalOpen(false);
  };

  const handleDelete = (id: string, type: 'tags' | 'shifts' | 'rules', name?: string) => {
    if (type === 'tags' && (name === 'Trabalho' || name === 'Folga')) {
      alert("Este tipo é padrão do sistema e não pode ser removido.");
      return;
    }
    if(!confirm("Tem certeza que deseja remover?")) return;
    if(type === 'tags') {
      const u = dayTypes.filter(d => d.id !== id);
      setDayTypes(u); saveDayTypes(u);
    } else if (type === 'shifts') {
      const u = shifts.filter(s => s.id !== id);
      setShifts(u); saveWorkShifts(u);
    } else {
      const u = rules.filter(r => r.id !== id);
      setRules(u); saveShiftRules(u);
    }
  };

  const toggleBlockedDay = (dayIndex: number) => {
    const current = formRule.blockedWeekDays || [];
    if (current.includes(dayIndex)) {
      setFormRule({...formRule, blockedWeekDays: current.filter(d => d !== dayIndex)});
    } else {
      setFormRule({...formRule, blockedWeekDays: [...current, dayIndex].sort()});
    }
  };

  const weekDays = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

  const renderRuleVisual = (work: number, off: number) => {
    return (
      <div className="flex gap-1 mt-2 justify-center">
        {Array.from({ length: work }).map((_, i) => (
          <div key={`w-${i}`} className="w-3 h-3 md:w-4 md:h-4 rounded bg-blue-500" title="Trabalho"></div>
        ))}
        {Array.from({ length: off }).map((_, i) => (
          <div key={`o-${i}`} className="w-3 h-3 md:w-4 md:h-4 rounded bg-slate-300 border border-slate-200" title="Folga"></div>
        ))}
      </div>
    );
  };

  // Helper para calcular duração
  const calculateShiftDuration = (start: string, end: string, breakMins: number = 0) => {
     if (!start || !end) return '';
     const [h1, m1] = start.split(':').map(Number);
     const [h2, m2] = end.split(':').map(Number);
     
     let totalMins = (h2 * 60 + m2) - (h1 * 60 + m1);
     if (totalMins < 0) totalMins += 24 * 60;
     
     const workMins = Math.max(0, totalMins - breakMins);
     
     const h = Math.floor(workMins / 60);
     const m = workMins % 60;
     
     return `${h.toString().padStart(2,'0')}:${m.toString().padStart(2,'0')}h`;
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-fade-in pb-20 md:pb-6">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">DNA da Escala</h2>
          <p className="text-slate-500 text-sm">Configure turnos, tipos de dia e regras de rodízio.</p>
        </div>

        <div className="bg-white p-1 rounded-lg border border-slate-200 flex shadow-sm">
           <button onClick={() => setActiveTab('rules')} className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'rules' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <i className="fa-solid fa-arrows-spin mr-2"></i>Regras
          </button>
          <button onClick={() => setActiveTab('shifts')} className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'shifts' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <i className="fa-regular fa-clock mr-2"></i>Turnos
          </button>
           <button onClick={() => setActiveTab('tags')} className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${activeTab === 'tags' ? 'bg-blue-50 text-blue-700 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}>
            <i className="fa-solid fa-tag mr-2"></i>Tags
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm min-h-[400px] p-6">
        
        <div className="flex justify-between items-center mb-6">
          <h3 className="font-bold text-slate-700 text-lg">
            {activeTab === 'rules' && 'Regras de Escala'}
            {activeTab === 'shifts' && 'Turnos de Trabalho'}
            {activeTab === 'tags' && 'Legendas e Configurações'}
          </h3>
          
          <div className="relative">
             <LockOverlay isPro={isPro || !isRuleLimitReached} message="Limite atingido">
                <button 
                  onClick={handleOpenCreate}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm flex items-center gap-2"
                >
                  <i className="fa-solid fa-plus"></i> <span className="hidden md:inline">Adicionar</span>
                  {activeTab === 'rules' && !isPro && <span className="opacity-75 text-[10px] font-mono">({customRulesCount}/2)</span>}
                </button>
             </LockOverlay>
          </div>
        </div>

        {activeTab === 'rules' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {rules.map(rule => {
              const isCustom = (rule.blockedWeekDays?.length || 0) > 0;
              return (
              <div key={rule.id} className="relative">
                <LockOverlay isPro={isPro} message="Edição bloqueada">
                  <div 
                    onClick={() => isPro && handleOpenEdit(rule, 'rules')}
                    className={`p-4 rounded-xl border transition-all relative group cursor-pointer hover:shadow-md 
                      ${isCustom ? 'bg-indigo-50 border-indigo-200 hover:border-indigo-300' : 'bg-slate-50 border-slate-200 hover:border-blue-300'}
                    `}
                  >
                    <div className="absolute top-3 right-3 flex gap-2 z-10">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDelete(rule.id, 'rules'); }}
                        className="text-slate-300 hover:text-red-500 transition-colors"
                        title="Excluir"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                    <div className="flex items-center gap-3 mb-2">
                      <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${rule.rotationEnabled ? 'bg-purple-100 text-purple-600' : 'bg-white border border-slate-200 text-blue-600'}`}>
                        <i className="fa-solid fa-repeat"></i>
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 flex items-center gap-2 text-sm md:text-base">{rule.name}</h4>
                        <span className="text-xs text-slate-500">Ciclo {rule.workDays}x{rule.offDays}</span>
                      </div>
                    </div>
                    {isCustom && (
                      <div className="mb-2 text-[10px] bg-red-50 text-red-700 px-2 py-1 rounded border border-red-100 flex flex-col gap-1">
                        <div className="flex items-center gap-1 font-bold">
                           <i className="fa-solid fa-ban"></i>
                           Bloqueios: {rule.blockedWeekDays?.map(d => weekDays[d]).join(', ')}
                        </div>
                      </div>
                    )}
                    <div className="bg-white p-2 rounded-lg border border-slate-100 pointer-events-none">
                      {renderRuleVisual(rule.workDays, rule.offDays)}
                    </div>
                  </div>
                </LockOverlay>
              </div>
            )})}
          </div>
        )}

        {activeTab === 'shifts' && (
          <div className="space-y-3">
            {shifts.map(shift => (
              <div key={shift.id} className="block w-full">
                <LockOverlay isPro={isPro} message="Edição bloqueada" blurAmount="blur-none">
                  <div 
                    onClick={() => isPro && handleOpenEdit(shift, 'shifts')}
                    className="flex items-center justify-between p-3 md:p-4 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors group cursor-pointer hover:border-blue-300 w-full"
                  >
                    <div className="flex items-center gap-4">
                      <div 
                        className="w-10 h-10 md:w-12 md:h-12 rounded-full flex items-center justify-center font-bold font-mono border shadow-sm text-xs md:text-sm"
                        style={{ backgroundColor: shift.backgroundColor || '#3b82f6', color: shift.textColor || '#fff' }}
                      >
                        {shift.code}
                      </div>
                      <div>
                        <h4 className="font-bold text-slate-800 text-sm md:text-base">{shift.name}</h4>
                        <div className="flex flex-col text-xs text-slate-500 mt-1 gap-1">
                          <span className="font-mono text-slate-700 font-bold flex items-center gap-1">
                             <i className="fa-regular fa-clock text-slate-400"></i> {shift.startTime} - {shift.endTime} = 
                             <i className="fa-solid fa-stopwatch text-slate-400 ml-1"></i> {calculateShiftDuration(shift.startTime, shift.endTime, shift.breakDuration || 0)} Escala / 
                             <i className="fa-solid fa-mug-hot text-slate-400 ml-1"></i> {shift.breakDuration || 0}m Intervalo
                          </span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleDelete(shift.id, 'shifts'); }}
                        className="w-8 h-8 flex items-center justify-center text-slate-300 hover:text-red-500 rounded-full hover:bg-white transition-all"
                      >
                        <i className="fa-solid fa-trash"></i>
                      </button>
                    </div>
                  </div>
                </LockOverlay>
              </div>
            ))}
          </div>
        )}

        {activeTab === 'tags' && (
          <div className="space-y-8">
               <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {dayTypes.map(dt => (
                    <div key={dt.id} className="relative">
                      <LockOverlay isPro={isPro} message="Bloqueado">
                        <div 
                          onClick={() => isPro && handleOpenEdit(dt, 'tags')}
                          className="flex flex-col items-center p-3 rounded-xl border border-slate-200 hover:shadow-sm transition-all relative group cursor-pointer hover:border-blue-300 bg-white"
                        >
                          <div className={`w-8 h-8 md:w-10 md:h-10 rounded-full mb-2 shadow-sm ${dt.color} border-2 border-white flex items-center justify-center`}>
                             {/* Show Code if Available */}
                             {dt.code && <span className="text-[10px] font-bold text-white opacity-80">{dt.code}</span>}
                          </div>
                          <h4 className="font-bold text-slate-800 text-center text-xs">{dt.name}</h4>
                        </div>
                      </LockOverlay>
                    </div>
                  ))}
               </div>
          </div>
        )}

      </div>

      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        title={
          (activeTab === 'rules') ? (formRule.id ? 'Editar Regra' : 'Nova Regra') : 
          (activeTab === 'shifts' || (activeTab === 'tags' && formShift.code)) ? (formShift.id ? 'Editar Turno' : 'Novo Turno') : 
          (formType.id ? 'Editar Tag' : 'Nova Tag')
        }
      >
        {/* Forms... (Mantidos sem alterações) */}
        {activeTab === 'rules' && (
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome da Regra</label>
              <input type="text" placeholder="Ex: 5x1 Padrão" className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 outline-none" value={formRule.name} onChange={e => setFormRule({...formRule, name: e.target.value})} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Trabalho</label>
                <div className="relative">
                   <input type="number" min="1" className="w-full pl-3 pr-8 py-2 border rounded-lg font-bold text-center" value={formRule.workDays} onChange={e => setFormRule({...formRule, workDays: parseInt(e.target.value)})} />
                   <span className="absolute right-3 top-2.5 text-xs text-slate-400">Dias</span>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Folga</label>
                <div className="relative">
                   <input type="number" min="1" className="w-full pl-3 pr-8 py-2 border rounded-lg font-bold text-center" value={formRule.offDays} onChange={e => setFormRule({...formRule, offDays: parseInt(e.target.value)})} />
                   <span className="absolute right-3 top-2.5 text-xs text-slate-400">Dias</span>
                </div>
              </div>
            </div>
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mt-2">
               <label className="block text-xs font-bold text-red-500 uppercase mb-2 flex items-center gap-2"><i className="fa-solid fa-ban"></i> Dias Bloqueados (Gera Banco)</label>
               <div className="flex gap-2 flex-wrap justify-center sm:justify-start">
                  {weekDays.map((day, idx) => {
                    const isSelected = formRule.blockedWeekDays?.includes(idx);
                    return (
                      <button key={idx} onClick={() => toggleBlockedDay(idx)} className={`w-10 h-8 flex items-center justify-center rounded text-xs font-bold border transition-all ${isSelected ? 'bg-red-500 text-white border-red-600 shadow-sm' : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-100'}`}>{day}</button>
                    );
                  })}
               </div>
            </div>
            <button onClick={handleSaveRule} className="w-full py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md">Salvar Regra</button>
          </div>
        )}

        {(activeTab === 'shifts' || (activeTab === 'tags' && formShift.code)) && (
          <div className="space-y-3">
             <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome</label>
                  <input type="text" placeholder="Ex: Manhã A" className="w-full px-3 py-2 border rounded-lg outline-none" value={formShift.name} onChange={e => setFormShift({...formShift, name: e.target.value})} />
                </div>
                <div>
                   <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sigla</label>
                   <input type="text" placeholder="M1" className="w-full px-3 py-2 border rounded-lg outline-none text-center font-bold uppercase" value={formShift.code} onChange={e => setFormShift({...formShift, code: e.target.value})} />
                </div>
             </div>
             <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Início</label>
                  <input type="time" className="w-full px-3 py-2 border rounded-lg outline-none" value={formShift.startTime} onChange={e => setFormShift({...formShift, startTime: e.target.value})} />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Fim</label>
                  <input type="time" className="w-full px-3 py-2 border rounded-lg outline-none" value={formShift.endTime} onChange={e => setFormShift({...formShift, endTime: e.target.value})} />
                </div>
             </div>
             <div className="bg-slate-50 p-3 rounded-lg border border-slate-100 mt-1">
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2 flex items-center gap-2"><i className="fa-solid fa-mug-hot text-amber-600"></i> Intervalo / Pausa</label>
                <div className="grid grid-cols-2 gap-3">
                   <div>
                      <label className="block text-[10px] text-slate-400 font-bold mb-1">Horário Início</label>
                      <input type="time" className="w-full px-2 py-1.5 border rounded-lg outline-none bg-white text-sm" value={formShift.breakStartTime} onChange={e => setFormShift({...formShift, breakStartTime: e.target.value})} />
                   </div>
                   <div>
                      <label className="block text-[10px] text-slate-400 font-bold mb-1">Duração (Min)</label>
                      <input type="number" min="0" step="5" className="w-full px-2 py-1.5 border rounded-lg outline-none bg-white text-sm font-bold text-center" value={formShift.breakDuration} onChange={e => setFormShift({...formShift, breakDuration: parseInt(e.target.value)})} />
                   </div>
                </div>
             </div>
             <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                <div>
                   <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Cor Fundo</label>
                   <input type="color" className="w-full h-10 border rounded cursor-pointer" value={formShift.backgroundColor} onChange={e => setFormShift({...formShift, backgroundColor: e.target.value})} />
                </div>
                <div>
                   <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Cor Texto</label>
                   <input type="color" className="w-full h-10 border rounded cursor-pointer" value={formShift.textColor} onChange={e => setFormShift({...formShift, textColor: e.target.value})} />
                </div>
             </div>
             <button onClick={handleSaveShift} className="w-full py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md mt-2">Salvar Turno</button>
          </div>
        )}

        {(activeTab === 'tags' && !formShift.code) && (
          <div className="space-y-4">
             <div className="grid grid-cols-3 gap-3">
               <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Nome</label>
                  <input type="text" placeholder="Ex: Treinamento" className="w-full px-3 py-2 border rounded-lg outline-none" value={formType.name} onChange={e => setFormType({...formType, name: e.target.value})} disabled={formType.name === 'Trabalho' || formType.name === 'Folga'} />
               </div>
               <div>
                  <label className="block text-xs font-bold text-slate-500 uppercase mb-1">Sigla</label>
                  <input type="text" placeholder="TR" maxLength={3} className="w-full px-3 py-2 border rounded-lg outline-none text-center font-bold uppercase" value={formType.code || ''} onChange={e => setFormType({...formType, code: e.target.value.toUpperCase()})} />
               </div>
             </div>
             <div>
                <label className="block text-xs font-bold text-slate-500 uppercase mb-2">Cor de Identificação</label>
                <div className="flex gap-2 flex-wrap justify-center bg-slate-50 p-2 rounded-lg border border-slate-100">
                  {colors.map(c => (
                    <button key={c.value} onClick={() => setFormType({...formType, color: c.value})} className={`w-8 h-8 rounded-full ${c.value} border-2 transition-transform ${formType.color === c.value ? 'border-slate-600 scale-110 shadow-sm' : 'border-transparent hover:scale-105'}`} title={c.label} />
                  ))}
                </div>
             </div>
             <div className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100">
                <input type="checkbox" id="isOff" className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500" checked={formType.isOffDay} onChange={e => setFormType({...formType, isOffDay: e.target.checked})} />
                <label htmlFor="isOff" className="text-sm text-slate-700 select-none font-medium">Contar como Folga/Ausência</label>
             </div>
             <button onClick={handleSaveType} className="w-full py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-md">Salvar Tag</button>
          </div>
        )}
      </Modal>

    </div>
  );
};
