
import React, { useState, useEffect, useRef } from 'react';
import { Employee, ShiftRule, WorkShift, DayType, ScheduleConfig, DailyStatus } from '../types';
import { getEmployees, saveEmployees, getShiftRules, getWorkShifts, getDayTypes } from '../services/storage';
import { generatePreview } from '../services/scheduleEngine';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  const contentRef = useRef<HTMLDivElement>(null);

  // Bloqueia scroll do fundo e reseta scroll do modal ao abrir
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      if (contentRef.current) {
        contentRef.current.scrollTop = 0;
      }
    } else {
      document.body.style.overflow = 'unset';
    }
    return () => { document.body.style.overflow = 'unset'; };
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div 
      className="fixed inset-0 z-[60] flex justify-center bg-black/60 backdrop-blur-sm animate-fade-in
                 /* MOBILE: items-start + padding para não cortar no topo */
                 items-start p-4 
                 /* DESKTOP: items-center para centralizar verticalmente */
                 md:items-center"
      onClick={onClose}
    >
      {/* 
         MODAL CONTENT
         - flex flex-col: Para estruturar header fixo e corpo rolável.
         - max-h-[90vh]: Nunca ultrapassa 90% da altura da tela.
         - m-auto: Garante posicionamento correto no flex container.
      */}
      <div 
        className="bg-white w-full md:max-w-2xl flex flex-col 
                   max-h-[90vh] m-auto
                   rounded-xl shadow-2xl relative overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        
        {/* Header - Fixo */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 flex-shrink-0 bg-white">
          <h3 className="text-lg font-bold text-slate-800 line-clamp-1">{title}</h3>
          <button 
            onClick={onClose} 
            className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-slate-50 rounded-full transition-colors focus:outline-none"
          >
            <i className="fa-solid fa-times text-lg"></i>
          </button>
        </div>
        
        {/* Content - Rolável (O segredo do scroll interno) */}
        <div 
          ref={contentRef}
          className="p-6 overflow-y-auto custom-scrollbar flex-1 overscroll-contain"
        >
          {children}
        </div>
      </div>
    </div>
  );
};

// Render Helper for Week Preview
const WeekDayCard: React.FC<{ status: DailyStatus }> = ({ status }) => {
  const dateObj = new Date(status.date);
  // Ajuste de fuso horário manual simples para exibição correta do dia da semana
  const dayOfWeek = dateObj.toLocaleDateString('pt-BR', { weekday: 'short', timeZone: 'UTC' });
  const dayNum = dateObj.getUTCDate();
  
  return (
    <div className={`
      flex flex-col items-center justify-center p-2 rounded-lg border text-center min-w-[70px] sm:min-w-[80px] flex-shrink-0
      ${status.type === 'WORK' ? 'bg-blue-50 border-blue-100' : 'bg-slate-100 border-slate-200'}
    `}>
       <span className="text-xs font-bold uppercase text-slate-500 mb-1">{dayOfWeek}</span>
       <span className="text-lg font-bold text-slate-800 mb-1">{dayNum}</span>
       <div className={`w-3 h-3 rounded-full ${status.color}`}></div>
       <span className="text-[10px] text-slate-500 mt-1 truncate w-full px-1">{status.description}</span>
       {status.shiftCode && <span className="text-[9px] font-mono text-blue-600 font-bold">{status.shiftCode}</span>}
    </div>
  );
};

export const DistributionView: React.FC = () => {
  // Data
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [rules, setRules] = useState<ShiftRule[]>([]);
  const [shifts, setShifts] = useState<WorkShift[]>([]);
  const [dayTypes, setDayTypes] = useState<DayType[]>([]);

  // UI
  const [filterText, setFilterText] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);

  // Config State (Inside Modal)
  const [config, setConfig] = useState<ScheduleConfig>({
    ruleId: '',
    shiftId: '',
    startDate: new Date().toISOString().split('T')[0],
    customCode: '' // Novo campo para sigla
  });
  
  // Preview Data
  const [previewData, setPreviewData] = useState<DailyStatus[]>([]);

  useEffect(() => {
    setEmployees(getEmployees());
    setRules(getShiftRules());
    setShifts(getWorkShifts());
    setDayTypes(getDayTypes());
  }, []);

  // Update preview whenever config changes
  useEffect(() => {
    if (config.ruleId && config.startDate && isModalOpen) {
      // Nota: Passamos [] para absences aqui, pois queremos ver o PADRÃO da regra (5x1, etc),
      // não o status real do funcionário com férias, ao configurar o ciclo.
      const preview = generatePreview(
        config.startDate, 
        7, 
        config, 
        rules, 
        shifts, 
        dayTypes,
        [] 
      );
      setPreviewData(preview);
    } else {
      setPreviewData([]);
    }
  }, [config, rules, shifts, dayTypes, isModalOpen]);

  const handleOpenConfig = (emp: Employee) => {
    setSelectedEmpId(emp.id);
    if (emp.scheduleConfig) {
      // Carrega config existente mas limpa customCode visualmente (já que removemos o campo)
      // O salvamento vai efetivar a limpeza
      setConfig({ ...emp.scheduleConfig, customCode: '' });
    } else {
      // Default to first rule/shift if available
      setConfig({
        ruleId: rules[0]?.id || '',
        shiftId: shifts[0]?.id || '',
        startDate: new Date().toISOString().split('T')[0],
        customCode: ''
      });
    }
    setIsModalOpen(true);
  };

  const handleSaveConfig = () => {
    if (!selectedEmpId) return;
    if (!config.ruleId || !config.shiftId) {
      alert("Selecione uma regra e um turno.");
      return;
    }

    const updatedEmployees = employees.map(emp => {
      if (emp.id === selectedEmpId) {
        // FORÇAMOS customCode para vazio aqui para garantir que use a sigla do turno (Shift Code)
        return { ...emp, scheduleConfig: { ...config, customCode: '' } };
      }
      return emp;
    });

    setEmployees(updatedEmployees);
    saveEmployees(updatedEmployees);
    setIsModalOpen(false);
  };

  const getRuleName = (id?: string) => rules.find(r => r.id === id)?.name || 'Não Definido';
  const getShiftName = (id?: string) => {
    const s = shifts.find(x => x.id === id);
    return s ? `${s.name} (${s.startTime}-${s.endTime})` : 'Não Definido';
  };
  const getShiftCode = (id?: string) => shifts.find(x => x.id === id)?.code || '';

  const filtered = employees.filter(e => e.name.toLowerCase().includes(filterText.toLowerCase()));

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Distribuição de Escalas</h2>
          <p className="text-slate-500 text-sm">Atribua turnos e regras de ciclo aos colaboradores.</p>
        </div>
      </div>

      {/* Filter */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
        <div className="relative">
           <i className="fa-solid fa-search absolute left-3 top-3 text-slate-400"></i>
           <input 
             type="text" 
             placeholder="Buscar colaborador..." 
             value={filterText}
             onChange={e => setFilterText(e.target.value)}
             className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
           />
        </div>
      </div>

      {/* Employee List */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {filtered.map(emp => (
          <div key={emp.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex items-center justify-between hover:shadow-md transition-all">
             <div className="flex items-center gap-4">
                <div className="w-12 h-12 rounded-full bg-slate-100 overflow-hidden border border-slate-200 flex-shrink-0">
                  <img src={emp.avatarUrl} alt={emp.name} className="w-full h-full object-cover" />
                </div>
                <div>
                   <h3 className="font-bold text-slate-800">{emp.name}</h3>
                   <p className="text-xs text-slate-500">{emp.role}</p>
                   
                   <div className="flex flex-wrap gap-2 mt-2">
                     {emp.scheduleConfig ? (
                       <>
                         <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-xs rounded-md font-medium border border-blue-200">
                           <i className="fa-solid fa-repeat mr-1"></i> {getRuleName(emp.scheduleConfig.ruleId)}
                         </span>
                         <span className="px-2 py-0.5 bg-purple-100 text-purple-700 text-xs rounded-md font-medium border border-purple-200">
                           {/* Exibe o código do turno diretamente, já que removemos a personalização */}
                           <i className="fa-regular fa-clock mr-1"></i> {getShiftCode(emp.scheduleConfig.shiftId)} - {getShiftName(emp.scheduleConfig.shiftId).split('(')[0]}
                         </span>
                       </>
                     ) : (
                        <span className="px-2 py-0.5 bg-amber-50 text-amber-600 text-xs rounded-md font-medium border border-amber-200 flex items-center">
                           <i className="fa-solid fa-triangle-exclamation mr-1"></i> Sem Escala
                        </span>
                     )}
                   </div>
                </div>
             </div>
             
             <button 
               onClick={() => handleOpenConfig(emp)}
               className="px-4 py-2 text-sm font-medium text-slate-600 bg-slate-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg transition-colors"
             >
               Configurar
             </button>
          </div>
        ))}
      </div>

      {/* Configuration Modal */}
      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title="Configurar Ciclo de Escala"
      >
        <div className="space-y-6">
           <div className="bg-blue-50 p-4 rounded-lg border border-blue-100 flex items-start gap-3">
              <i className="fa-solid fa-circle-info text-blue-600 mt-1"></i>
              <p className="text-sm text-blue-800">
                O <strong>Motor de Cálculo</strong> projetará as folgas automaticamente baseado na 
                data de início do ciclo.
              </p>
           </div>

           <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="col-span-2">
                 <label className="block text-sm font-medium text-slate-700 mb-1">Regra (Ciclo)</label>
                 <select 
                   value={config.ruleId}
                   onChange={e => setConfig({ ...config, ruleId: e.target.value })}
                   className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                 >
                   <option value="">Selecione...</option>
                   {rules.map(r => (
                     <option key={r.id} value={r.id}>{r.name} ({r.workDays}x{r.offDays})</option>
                   ))}
                 </select>
              </div>

              <div className="col-span-2">
                 <label className="block text-sm font-medium text-slate-700 mb-1">Turno de Trabalho</label>
                 <select 
                   value={config.shiftId}
                   onChange={e => setConfig({ ...config, shiftId: e.target.value })}
                   className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 bg-white"
                 >
                   <option value="">Selecione...</option>
                   {shifts.map(s => (
                     <option key={s.id} value={s.id}>{s.name} ({s.code}) - {s.startTime} às {s.endTime}</option>
                   ))}
                 </select>
                 <p className="text-xs text-slate-400 mt-1">A sigla deste turno será usada na Matrix.</p>
              </div>

              {/* Input de Sigla Personalizada REMOVIDO conforme solicitado */}

              <div className="col-span-2">
                 <label className="block text-sm font-medium text-slate-700 mb-1">
                    Início do Ciclo (Dia 1 de Trabalho)
                 </label>
                 <input 
                   type="date"
                   value={config.startDate}
                   onChange={e => setConfig({ ...config, startDate: e.target.value })}
                   className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 text-slate-600"
                 />
                 <p className="text-xs text-slate-400 mt-1">Data de referência para calcular o rodízio.</p>
              </div>
           </div>

           {/* Live Preview */}
           <div className="mt-4 pt-4 border-t border-slate-100">
              <label className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-3">
                Simulação (Próximos 7 dias a partir do início)
              </label>
              
              {previewData.length > 0 ? (
                 <div className="flex gap-2 overflow-x-auto pb-2 custom-scrollbar w-full">
                   {previewData.map((day, idx) => (
                      <WeekDayCard key={idx} status={day} />
                   ))}
                 </div>
              ) : (
                <div className="text-center py-4 bg-slate-50 rounded border border-dashed border-slate-300 text-slate-400 text-sm">
                   Selecione uma regra para visualizar.
                </div>
              )}
           </div>

           <button 
             onClick={handleSaveConfig}
             className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors shadow-md mt-2"
           >
             Aplicar Escala
           </button>
        </div>
      </Modal>

    </div>
  );
};
