
import React, { useState, useEffect } from 'react';
import { Branch, Department, Employee } from '../types';
import { 
  getBranches, saveBranches, 
  getDepartments, saveDepartments, 
  getEmployees, saveEmployees,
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

export const StructureView: React.FC = () => {
  const isPro = getLicense().isActive;

  const [activeTab, setActiveTab] = useState<'branches' | 'departments'>('branches');
  
  // State Data
  const [branches, setBranches] = useState<Branch[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  
  // Form States (with IDs for editing)
  const [formBranch, setFormBranch] = useState<Partial<Branch>>({ name: '', city: '' });
  const [formDept, setFormDept] = useState<Partial<Department>>({ name: '', branchId: '' });

  // Load Data on Mount
  useEffect(() => {
    setBranches(getBranches());
    setDepartments(getDepartments());
  }, []);

  const handleOpenCreate = () => {
    if (activeTab === 'branches') {
       setFormBranch({ name: '', city: '' });
    } else {
       setFormDept({ name: '', branchId: '' });
    }
    setIsModalOpen(true);
  };

  const handleOpenEdit = (item: any, type: 'branch' | 'dept') => {
    if (type === 'branch') {
      setFormBranch({ ...item });
    } else {
      setFormDept({ ...item });
    }
    setIsModalOpen(true);
  };

  const handleSaveBranch = () => {
    if (!formBranch.name?.trim() || !formBranch.city?.trim()) return;
    
    let updated: Branch[];

    if (formBranch.id) {
       // Edit
       updated = branches.map(b => b.id === formBranch.id ? { ...b, name: formBranch.name!, city: formBranch.city!, code: formBranch.name!.substring(0, 3).toUpperCase() } : b);
    } else {
      // Create
      const newBranch: Branch = {
        id: crypto.randomUUID(),
        name: formBranch.name!,
        code: formBranch.name!.substring(0, 3).toUpperCase(),
        city: formBranch.city!,
        active: true
      };
      updated = [...branches, newBranch];
    }
    
    setBranches(updated);
    saveBranches(updated);
    setIsModalOpen(false);
  };

  const handleSaveDept = () => {
    if (!formDept.name?.trim() || !formDept.branchId) return;

    let updated: Department[];

    if (formDept.id) {
      // Edit
      updated = departments.map(d => d.id === formDept.id ? { ...d, name: formDept.name!, branchId: formDept.branchId! } : d);
    } else {
      // Create
      const colors = ['bg-red-100 text-red-700', 'bg-blue-100 text-blue-700', 'bg-green-100 text-green-700', 'bg-purple-100 text-purple-700', 'bg-amber-100 text-amber-700'];
      const randomColor = colors[Math.floor(Math.random() * colors.length)];

      const newDept: Department = {
        id: crypto.randomUUID(),
        branchId: formDept.branchId!,
        name: formDept.name!,
        color: randomColor
      };
      updated = [...departments, newDept];
    }

    setDepartments(updated);
    saveDepartments(updated);
    setIsModalOpen(false);
  };

  const handleDeleteBranch = (id: string) => {
    // 1. Análise de Impacto
    const branchDepts = departments.filter(d => d.branchId === id);
    const branchDeptIds = branchDepts.map(d => d.id);
    
    const allEmployees = getEmployees();
    const affectedEmployees = allEmployees.filter(e => branchDeptIds.includes(e.departmentId));

    let message = `Tem certeza que deseja excluir esta unidade?\nIsso removerá ${branchDepts.length} setores vinculados.`;
    
    if (affectedEmployees.length > 0) {
      message += `\n\n⚠️ ATENÇÃO: ${affectedEmployees.length} colaboradores perderão o vínculo com o setor e precisarão ser realocados.`;
    }

    if (confirm(message)) {
      // 2. Desvincular Colaboradores (Segurança de Dados)
      if (affectedEmployees.length > 0) {
        const updatedEmployees = allEmployees.map(e => {
          if (branchDeptIds.includes(e.departmentId)) {
            return { ...e, departmentId: '' }; // Remove o vínculo mas mantêm o funcionário
          }
          return e;
        });
        saveEmployees(updatedEmployees);
      }

      // 3. Remover Filial
      const updatedBranches = branches.filter(b => b.id !== id);
      setBranches(updatedBranches);
      saveBranches(updatedBranches);
      
      // 4. Remover Departamentos Órfãos
      const updatedDepts = departments.filter(d => d.branchId !== id);
      setDepartments(updatedDepts);
      saveDepartments(updatedDepts);
    }
  };

  const handleDeleteDept = (id: string) => {
    const allEmployees = getEmployees();
    const affectedEmployees = allEmployees.filter(e => e.departmentId === id);

    let message = "Excluir este setor?";
    if (affectedEmployees.length > 0) {
      message += `\n\n⚠️ ${affectedEmployees.length} colaboradores ficarão sem setor.`;
    }

    if(confirm(message)) {
      // Desvincular colaboradores
      if (affectedEmployees.length > 0) {
        const updatedEmployees = allEmployees.map(e => {
          if (e.departmentId === id) {
            return { ...e, departmentId: '' };
          }
          return e;
        });
        saveEmployees(updatedEmployees);
      }

      // Excluir setor
      const updated = departments.filter(d => d.id !== id);
      setDepartments(updated);
      saveDepartments(updated);
    }
  };

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6 animate-fade-in">
      
      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Estrutura Organizacional</h2>
          <p className="text-slate-500 text-sm">Gerencie filiais e departamentos.</p>
        </div>
        
        <div className="bg-white p-1 rounded-lg border border-slate-200 flex shadow-sm">
          <button
            onClick={() => setActiveTab('branches')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${
              activeTab === 'branches' 
              ? 'bg-blue-50 text-blue-700 shadow-sm' 
              : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <i className="fa-solid fa-building mr-2"></i>
            Unidades (Filiais)
          </button>
          <button
            onClick={() => setActiveTab('departments')}
            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${
              activeTab === 'departments' 
              ? 'bg-blue-50 text-blue-700 shadow-sm' 
              : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <i className="fa-solid fa-layer-group mr-2"></i>
            Setores
          </button>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm min-h-[400px]">
        
        {/* Empty State */}
        {activeTab === 'branches' && branches.length === 0 && (
          <div className="flex flex-col items-center justify-center h-96 text-center p-8">
            <div className="w-16 h-16 bg-blue-50 text-blue-500 rounded-full flex items-center justify-center mb-4 text-2xl">
              <i className="fa-solid fa-building"></i>
            </div>
            <h3 className="text-lg font-bold text-slate-800">Nenhuma Unidade Cadastrada</h3>
            <p className="text-slate-500 mb-6 max-w-sm">
              Comece cadastrando a matriz ou filiais para organizar sua equipe.
            </p>
            <button 
              onClick={handleOpenCreate}
              className="px-6 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium transition-colors shadow-sm flex items-center gap-2"
            >
              <i className="fa-solid fa-plus"></i> Nova Unidade
            </button>
          </div>
        )}

        {/* Branches List */}
        {activeTab === 'branches' && branches.length > 0 && (
          <div className="p-6">
            <div className="flex justify-end mb-4">
              <button 
                onClick={handleOpenCreate}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm flex items-center gap-2"
              >
                <i className="fa-solid fa-plus"></i> Adicionar Unidade
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {branches.map(branch => (
                <div key={branch.id} className="relative">
                  <LockOverlay isPro={isPro} message="Edição bloqueada no modo Free">
                    <div 
                      onClick={() => isPro && handleOpenEdit(branch, 'branch')}
                      className="group p-5 border border-slate-200 rounded-xl hover:shadow-md transition-all bg-slate-50 hover:bg-white relative cursor-pointer hover:border-blue-300 h-full"
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="w-10 h-10 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-600 shadow-sm">
                          <i className="fa-solid fa-store"></i>
                        </div>
                        <button 
                          onClick={(e) => { e.stopPropagation(); handleDeleteBranch(branch.id); }}
                          className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-2 rounded-full transition-all"
                          title="Excluir Unidade"
                        >
                          <i className="fa-solid fa-trash"></i>
                        </button>
                      </div>
                      <h3 className="font-bold text-slate-800">{branch.name}</h3>
                      <div className="flex items-center text-xs text-slate-500 mt-1 gap-2">
                        <span><i className="fa-solid fa-location-dot mr-1"></i>{branch.city}</span>
                        <span className="bg-slate-200 px-1.5 rounded text-[10px] font-mono">{branch.code}</span>
                      </div>
                      <div className="mt-4 pt-3 border-t border-slate-200 flex items-center justify-between text-xs">
                        <span className="text-slate-500">Setores: {departments.filter(d => d.branchId === branch.id).length}</span>
                        <span className="text-green-600 font-medium bg-green-50 px-2 py-0.5 rounded-full">Ativa</span>
                      </div>
                    </div>
                  </LockOverlay>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Departments List */}
        {activeTab === 'departments' && (
          <div className="p-6">
            <div className="flex justify-end mb-4">
               <button 
                onClick={() => {
                   if(branches.length === 0) {
                     alert("Cadastre uma unidade primeiro!");
                     return;
                   }
                   handleOpenCreate();
                }}
                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium text-sm transition-colors shadow-sm flex items-center gap-2"
              >
                <i className="fa-solid fa-plus"></i> Adicionar Setor
              </button>
            </div>

            {departments.length === 0 ? (
               <div className="text-center py-12">
                 <p className="text-slate-400">Nenhum setor cadastrado ainda.</p>
               </div>
            ) : (
              <div className="space-y-6">
                {branches.map(branch => {
                  const branchDepts = departments.filter(d => d.branchId === branch.id);
                  if (branchDepts.length === 0) return null;
                  
                  return (
                    <div key={branch.id}>
                      <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-3 flex items-center gap-2">
                        <i className="fa-solid fa-store"></i> {branch.name}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                        {branchDepts.map(dept => (
                          <div key={dept.id} className="relative">
                             <LockOverlay isPro={isPro} message="Edição bloqueada no modo Free">
                                {/* CARD AUMENTADO: p-5 e min-h-[100px] */}
                                <div 
                                  onClick={() => isPro && handleOpenEdit(dept, 'dept')}
                                  className="flex items-center justify-between p-5 min-h-[100px] rounded-xl border border-slate-100 bg-white shadow-sm hover:shadow-md transition-all group cursor-pointer hover:border-blue-300"
                                >
                                  <div className="flex items-center gap-3">
                                    <div className={`w-4 h-4 rounded-full ${dept.color} shadow-sm`}></div>
                                    <span className="font-bold text-slate-700 text-sm">{dept.name}</span>
                                  </div>
                                  <button 
                                    onClick={(e) => { e.stopPropagation(); handleDeleteDept(dept.id); }}
                                    className="text-slate-300 hover:text-red-500 hover:bg-red-50 p-2 rounded-full transition-all"
                                    title="Excluir Setor"
                                  >
                                    <i className="fa-solid fa-trash"></i>
                                  </button>
                                </div>
                             </LockOverlay>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)}
        title={
          activeTab === 'branches' 
          ? (formBranch.id ? 'Editar Unidade' : 'Nova Unidade')
          : (formDept.id ? 'Editar Setor' : 'Novo Setor')
        }
      >
        {activeTab === 'branches' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome da Filial</label>
              <input 
                type="text" 
                value={formBranch.name}
                onChange={(e) => setFormBranch({...formBranch, name: e.target.value})}
                placeholder="Ex: Matriz - São Paulo"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Cidade</label>
              <input 
                type="text" 
                value={formBranch.city}
                onChange={(e) => setFormBranch({...formBranch, city: e.target.value})}
                placeholder="Ex: São Paulo"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button 
              onClick={handleSaveBranch}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors mt-2"
            >
              Salvar Unidade
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Unidade Vinculada</label>
              <select 
                value={formDept.branchId}
                onChange={(e) => setFormDept({...formDept, branchId: e.target.value})}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Selecione uma unidade...</option>
                {branches.map(b => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
             <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome do Setor</label>
              <input 
                type="text" 
                value={formDept.name}
                onChange={(e) => setFormDept({...formDept, name: e.target.value})}
                placeholder="Ex: Recepção, Limpeza..."
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button 
              onClick={handleSaveDept}
              className="w-full py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors mt-2"
            >
              Salvar Setor
            </button>
          </div>
        )}
      </Modal>

    </div>
  );
};
