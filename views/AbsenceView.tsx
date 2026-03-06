
import React, { useState, useEffect } from 'react';
import { Employee, Absence, DayType } from '../types';
import { getEmployees, saveEmployees, getDayTypes } from '../services/storage';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6 transform transition-all scale-100">
        <div className="flex justify-between items-center mb-4 border-b border-slate-100 pb-2">
          <h3 className="text-lg font-bold text-slate-800">{title}</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-red-500 transition-colors">
            <i className="fa-solid fa-times text-xl"></i>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};

export const AbsenceView: React.FC = () => {
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [availableTypes, setAvailableTypes] = useState<DayType[]>([]);
  const [selectedEmpId, setSelectedEmpId] = useState<string | null>(null);
  const [filterText, setFilterText] = useState('');
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  // Agora o formAbsence pode ter ID para edição
  const [formAbsence, setFormAbsence] = useState<Partial<Absence>>({
    id: undefined,
    type: 'VACATION',
    startDate: '',
    endDate: '',
    note: '',
    color: '' 
  });

  useEffect(() => {
    setEmployees(getEmployees());
    // Carrega os tipos configurados no DNA da Escala
    // Filtra "Trabalho" pois não é um tipo de ausência lançável
    const types = getDayTypes().filter(t => t.name !== 'Trabalho');
    setAvailableTypes(types);
  }, []);

  const selectedEmployee = employees.find(e => e.id === selectedEmpId);

  const handleSelectEmployee = (id: string) => {
    setSelectedEmpId(id);
  };

  const handleOpenAdd = () => {
    if(!selectedEmployee) return;
    
    // Pega o primeiro tipo disponível como default
    const defaultType = availableTypes.length > 0 ? availableTypes[0] : null;

    setFormAbsence({
      id: undefined, // Garante que é criação
      type: (defaultType?.name as any) || 'OUTROS',
      startDate: new Date().toISOString().split('T')[0],
      endDate: new Date().toISOString().split('T')[0],
      note: '',
      color: defaultType?.color || 'bg-slate-300'
    });
    setIsModalOpen(true);
  };

  const handleOpenEdit = (abs: Absence) => {
    if (!selectedEmployee) return;
    
    // Preenche o formulário com os dados existentes
    setFormAbsence({
      id: abs.id,
      type: abs.type,
      startDate: abs.startDate,
      endDate: abs.endDate,
      note: abs.note,
      color: abs.color
    });
    setIsModalOpen(true);
  };

  const handleTypeChange = (typeName: string) => {
     // Encontra o objeto DayType correspondente para pegar a cor correta
     const selectedType = availableTypes.find(t => t.name === typeName);
     
     setFormAbsence(prev => ({
       ...prev,
       type: typeName as any,
       color: selectedType?.color || 'bg-slate-300' // Aplica a cor configurada no DNA
     }));
  };

  const handleSaveAbsence = () => {
    if (!selectedEmpId || !formAbsence.startDate || !formAbsence.endDate) return;
    
    if (formAbsence.startDate > formAbsence.endDate) {
      alert("A data de término deve ser maior ou igual ao início.");
      return;
    }

    const updatedEmployees = employees.map(emp => {
      if (emp.id === selectedEmpId) {
        let newAbsences = [...(emp.absences || [])];

        if (formAbsence.id) {
           // EDIÇÃO: Atualiza o item existente
           newAbsences = newAbsences.map(a => a.id === formAbsence.id ? {
             ...a,
             type: formAbsence.type as any,
             startDate: formAbsence.startDate!,
             endDate: formAbsence.endDate!,
             note: formAbsence.note || '',
             color: formAbsence.color
           } : a);
        } else {
           // CRIAÇÃO: Adiciona novo
           newAbsences.push({
             id: crypto.randomUUID(),
             type: formAbsence.type as any,
             startDate: formAbsence.startDate!,
             endDate: formAbsence.endDate!,
             note: formAbsence.note || '',
             color: formAbsence.color
           });
        }

        return { ...emp, absences: newAbsences };
      }
      return emp;
    });

    setEmployees(updatedEmployees);
    saveEmployees(updatedEmployees);
    setIsModalOpen(false);
  };

  const handleDeleteAbsence = (absenceId: string) => {
    if (!confirm("Remover este lançamento?")) return;
    if (!selectedEmpId) return;

    const updatedEmployees = employees.map(emp => {
      if (emp.id === selectedEmpId) {
        return {
          ...emp,
          absences: (emp.absences || []).filter(a => a.id !== absenceId)
        };
      }
      return emp;
    });

    setEmployees(updatedEmployees);
    saveEmployees(updatedEmployees);
  };

  const filteredEmployees = employees.filter(e => e.name.toLowerCase().includes(filterText.toLowerCase()));

  const formatDate = (d: string) => {
    const parts = d.split('-');
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  };

  return (
    <div className="flex h-full animate-fade-in">
      
      {/* Left Sidebar - List */}
      <div className="w-80 bg-white border-r border-slate-200 flex flex-col z-10">
        <div className="p-4 border-b border-slate-100">
           <h2 className="font-bold text-slate-800 mb-2">Ausências</h2>
           <div className="relative">
             <i className="fa-solid fa-search absolute left-3 top-2.5 text-slate-400 text-xs"></i>
             <input 
               type="text" 
               placeholder="Buscar..." 
               value={filterText}
               onChange={e => setFilterText(e.target.value)}
               className="w-full pl-8 pr-3 py-1.5 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-blue-300"
             />
           </div>
        </div>
        <div className="flex-1 overflow-y-auto">
          {filteredEmployees.map(emp => {
            const hasAbsence = (emp.absences?.length || 0) > 0;
            return (
              <div 
                key={emp.id}
                onClick={() => handleSelectEmployee(emp.id)}
                className={`p-3 border-b border-slate-50 cursor-pointer hover:bg-slate-50 transition-colors flex items-center gap-3
                  ${selectedEmpId === emp.id ? 'bg-blue-50 border-r-4 border-r-blue-500' : ''}
                `}
              >
                 <div className="w-10 h-10 rounded-full bg-slate-100 overflow-hidden border border-slate-200 flex-shrink-0">
                    <img src={emp.avatarUrl} alt="" className="w-full h-full object-cover" />
                 </div>
                 <div className="overflow-hidden">
                    <h4 className={`text-sm font-bold truncate ${selectedEmpId === emp.id ? 'text-blue-700' : 'text-slate-700'}`}>{emp.name}</h4>
                    <p className="text-xs text-slate-400 truncate">{emp.role}</p>
                 </div>
                 {hasAbsence && (
                   <div className="ml-auto w-2 h-2 rounded-full bg-orange-400" title="Possui lançamentos"></div>
                 )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Main Area */}
      <div className="flex-1 bg-slate-50/50 flex flex-col p-6 overflow-hidden">
        {!selectedEmployee ? (
           <div className="h-full flex flex-col items-center justify-center text-slate-400">
             <div className="w-20 h-20 bg-slate-100 rounded-full flex items-center justify-center mb-4">
               <i className="fa-solid fa-umbrella-beach text-3xl opacity-50"></i>
             </div>
             <p>Selecione um colaborador para gerenciar.</p>
           </div>
        ) : (
          <div className="flex flex-col h-full">
             <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-4">
                   <div className="w-16 h-16 rounded-full bg-white border-2 border-white shadow-md overflow-hidden">
                      <img src={selectedEmployee.avatarUrl} alt="" className="w-full h-full object-cover" />
                   </div>
                   <div>
                      <h2 className="text-2xl font-bold text-slate-800">{selectedEmployee.name}</h2>
                      <p className="text-slate-500">{selectedEmployee.role}</p>
                   </div>
                </div>
                <button 
                  onClick={handleOpenAdd}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm transition-colors flex items-center gap-2"
                >
                  <i className="fa-solid fa-plus"></i> Lançar Ausência
                </button>
             </div>

             <div className="bg-white rounded-xl border border-slate-200 shadow-sm flex-1 overflow-hidden flex flex-col">
                <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/50">
                  <h3 className="font-bold text-slate-700">Histórico de Lançamentos</h3>
                </div>
                
                <div className="flex-1 overflow-y-auto p-2">
                   {(!selectedEmployee.absences || selectedEmployee.absences.length === 0) ? (
                      <div className="flex flex-col items-center justify-center h-40 text-slate-400 mt-10">
                        <p>Nenhuma ausência registrada.</p>
                      </div>
                   ) : (
                      <table className="w-full text-left border-collapse">
                        <thead>
                           <tr>
                             <th className="p-3 text-xs font-bold text-slate-400 uppercase border-b border-slate-100">Tipo</th>
                             <th className="p-3 text-xs font-bold text-slate-400 uppercase border-b border-slate-100">Período</th>
                             <th className="p-3 text-xs font-bold text-slate-400 uppercase border-b border-slate-100">Visualização</th>
                             <th className="p-3 text-xs font-bold text-slate-400 uppercase border-b border-slate-100 text-right">Ações</th>
                           </tr>
                        </thead>
                        <tbody>
                           {[...selectedEmployee.absences]
                              .sort((a,b) => b.startDate.localeCompare(a.startDate)) // Sort newest first
                              .map(abs => (
                             <tr 
                               key={abs.id} 
                               onClick={() => handleOpenEdit(abs)} // CLICÁVEL PARA EDIÇÃO
                               className="hover:bg-blue-50/50 transition-colors cursor-pointer group"
                               title="Clique para editar"
                             >
                               <td className="p-3 border-b border-slate-50 w-40">
                                 <span className="font-medium text-slate-700 text-sm">{abs.type}</span>
                               </td>
                               <td className="p-3 border-b border-slate-50 text-sm text-slate-600 w-48 font-mono">
                                  {formatDate(abs.startDate)} <i className="fa-solid fa-arrow-right mx-1 text-slate-300 text-xs"></i> {formatDate(abs.endDate)}
                               </td>
                               <td className="p-3 border-b border-slate-50">
                                  {abs.color ? (
                                    <div className={`px-2 py-1 rounded text-xs font-bold w-fit ${abs.color} border border-slate-200/50`}>
                                      {abs.type}
                                    </div>
                                  ) : <span className="text-xs text-slate-400">Padrão</span>}
                               </td>
                               <td className="p-3 border-b border-slate-50 text-right">
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleDeleteAbsence(abs.id); }}
                                    className="w-8 h-8 rounded-full hover:bg-red-50 text-slate-300 hover:text-red-500 transition-colors"
                                    title="Excluir"
                                  >
                                    <i className="fa-solid fa-trash"></i>
                                  </button>
                               </td>
                             </tr>
                           ))}
                        </tbody>
                      </table>
                   )}
                </div>
             </div>
          </div>
        )}
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={formAbsence.id ? "Editar Ausência" : "Lançar Ausência"}>
         <div className="space-y-4">
            
            {formAbsence.id && (
                <div className="bg-blue-50 text-blue-700 px-3 py-2 rounded text-xs font-bold mb-2 border border-blue-100 flex items-center gap-2">
                    <i className="fa-solid fa-pen-to-square"></i>
                    Editando registro existente
                </div>
            )}

            <div>
               <label className="block text-sm font-medium text-slate-700 mb-1">Tipo de Ausência</label>
               {availableTypes.length > 0 ? (
                 <select 
                   className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                   value={formAbsence.type}
                   onChange={e => handleTypeChange(e.target.value)}
                 >
                   {availableTypes.map(t => (
                     <option key={t.id} value={t.name}>{t.name}</option>
                   ))}
                 </select>
               ) : (
                 <div className="p-2 text-sm text-red-500 bg-red-50 rounded border border-red-100">
                   Nenhum tipo de ausência configurado no DNA da Escala.
                 </div>
               )}
               <p className="text-xs text-slate-400 mt-1">
                 As opções listadas aqui são configuradas na tela <strong>DNA da Escala > Tags</strong>.
               </p>
            </div>
            
            <div className="grid grid-cols-2 gap-4">
               <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Início</label>
                  <input 
                    type="date" 
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-slate-600"
                    value={formAbsence.startDate}
                    onChange={e => setFormAbsence({...formAbsence, startDate: e.target.value})}
                  />
               </div>
               <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Término</label>
                  <input 
                    type="date" 
                    className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-slate-600"
                    value={formAbsence.endDate}
                    onChange={e => setFormAbsence({...formAbsence, endDate: e.target.value})}
                  />
               </div>
            </div>

            {/* Visual Preview of the selected Color */}
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-100">
               <label className="block text-xs font-bold text-slate-400 uppercase mb-2">Visualização na Matrix</label>
               <div className={`px-3 py-2 rounded-md font-bold text-sm text-center border border-slate-200 ${formAbsence.color}`}>
                  {formAbsence.type} (EXEMPLO)
               </div>
               <p className="text-[10px] text-slate-400 mt-2 text-center">
                 A cor é definida automaticamente pela configuração da Tag selecionada.
               </p>
            </div>

            <div>
               <label className="block text-sm font-medium text-slate-700 mb-1">Observação (Opcional)</label>
               <input 
                 type="text" 
                 placeholder="Ex: Atestado médico de 3 dias" 
                 className="w-full px-3 py-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500"
                 value={formAbsence.note}
                 onChange={e => setFormAbsence({...formAbsence, note: e.target.value})}
               />
            </div>

            <div className="bg-amber-50 p-3 rounded-lg border border-amber-100 flex gap-2 items-start mt-2">
               <i className="fa-solid fa-triangle-exclamation text-amber-500 mt-0.5 text-xs"></i>
               <p className="text-xs text-amber-800">
                 Este lançamento <strong>sobrescreverá</strong> qualquer escala prevista para o período selecionado.
               </p>
            </div>

            <button 
              onClick={handleSaveAbsence}
              className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors shadow-sm mt-2"
            >
              {formAbsence.id ? 'Salvar Alterações' : 'Confirmar Lançamento'}
            </button>
         </div>
      </Modal>

    </div>
  );
};
