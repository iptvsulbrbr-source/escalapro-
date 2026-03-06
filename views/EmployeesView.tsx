
import React, { useState, useEffect } from 'react';
import { Employee, Department, Branch } from '../types';
import { getEmployees, saveEmployees, getDepartments, getBranches, getLicense } from '../services/storage';
import { generateAvatarAI, aiClient } from '../services/geminiService';
import { LockOverlay } from '../components/LockOverlay';
import { DragScrollContainer } from '../components/DragScrollContainer';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
}

const Modal: React.FC<ModalProps> = ({ isOpen, onClose, title, children }) => {
  if (!isOpen) return null;
  
  return (
    <div 
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm animate-fade-in p-4"
      onClick={onClose}
    >
      <div 
        className="bg-white rounded-xl shadow-2xl w-full max-w-lg flex flex-col max-h-[80vh] sm:max-h-[90vh] my-auto overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header Fixo */}
        <div className="flex justify-between items-center px-6 py-4 border-b border-slate-100 flex-shrink-0 bg-white z-10">
          <h3 className="text-lg font-bold text-slate-800">{title}</h3>
          <button 
            onClick={onClose} 
            className="text-slate-400 hover:text-red-500 transition-colors p-1 rounded-full hover:bg-slate-50 w-8 h-8 flex items-center justify-center"
          >
            <i className="fa-solid fa-times text-lg"></i>
          </button>
        </div>

        {/* Conteúdo com Drag Scroll Habilitado */}
        <DragScrollContainer className="flex-1 p-6">
          <div className="min-h-full">
             {children}
          </div>
        </DragScrollContainer>
      </div>
    </div>
  );
};

export const EmployeesView: React.FC = () => {
  const isPro = getLicense().isActive;

  // Data State
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);

  // UI State
  const [filterText, setFilterText] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isGeneratingAI, setIsGeneratingAI] = useState(false);

  // Form State
  const [formData, setFormData] = useState<Partial<Employee>>({
    name: '',
    role: '',
    email: '',
    phone: '',
    departmentId: '',
    hireDate: new Date().toISOString().split('T')[0],
    active: true,
    avatarUrl: ''
  });

  useEffect(() => {
    setEmployees(getEmployees());
    setDepartments(getDepartments());
    setBranches(getBranches());
  }, []);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const getBranchName = (deptId: string) => {
    const dept = departments.find(d => d.id === deptId);
    if (!dept) return '-';
    const branch = branches.find(b => b.id === dept.branchId);
    return branch ? branch.name : '-';
  };

  const getDeptColor = (deptId: string) => {
    const dept = departments.find(d => d.id === deptId);
    return dept ? dept.color : 'bg-slate-100 text-slate-600';
  };

  const getDeptName = (deptId: string) => {
     const dept = departments.find(d => d.id === deptId);
     return dept ? dept.name : 'Sem Setor';
  };

  const handleGenerateAvatar = async () => {
    if (!formData.role) {
      alert("Defina um cargo primeiro para gerar o avatar.");
      return;
    }

    setIsGeneratingAI(true);
    try {
      const base64Image = await generateAvatarAI(formData.role || 'Employee');
      if (base64Image) {
        setFormData(prev => ({ ...prev, avatarUrl: base64Image }));
      } else {
        alert("Não foi possível gerar o avatar. Verifique sua API Key.");
      }
    } catch (e) {
      alert("Erro ao conectar com Gemini AI.");
    } finally {
      setIsGeneratingAI(false);
    }
  };

  const handleUseDiceBear = () => {
    if(!formData.name) return;
    const seed = encodeURIComponent(formData.name);
    const url = `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&backgroundColor=b6e3f4`;
    setFormData(prev => ({ ...prev, avatarUrl: url }));
  }

  const handleSave = () => {
    if (!formData.name || !formData.role || !formData.departmentId) {
      alert("Preencha os campos obrigatórios.");
      return;
    }

    let finalAvatar = formData.avatarUrl;
    if (!finalAvatar) {
       const seed = encodeURIComponent(formData.name);
       finalAvatar = `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}&backgroundColor=b6e3f4`;
    }

    const newEmployee: Employee = {
      id: formData.id || crypto.randomUUID(),
      name: formData.name,
      role: formData.role,
      email: formData.email || '',
      phone: formData.phone || '',
      departmentId: formData.departmentId,
      hireDate: formData.hireDate || new Date().toISOString(),
      active: formData.active ?? true,
      avatarUrl: finalAvatar
    };

    let updatedList;
    if (formData.id) {
      updatedList = employees.map(e => e.id === formData.id ? newEmployee : e);
    } else {
      updatedList = [...employees, newEmployee];
    }

    setEmployees(updatedList);
    saveEmployees(updatedList);
    setIsModalOpen(false);
    resetForm();
  };

  const handleDelete = (id: string) => {
    if (confirm("Deseja desligar este colaborador?")) {
      const updatedList = employees.filter(e => e.id !== id);
      setEmployees(updatedList);
      saveEmployees(updatedList);
    }
  };

  const handleEdit = (emp: Employee) => {
    setFormData(emp);
    setIsModalOpen(true);
  }

  const resetForm = () => {
    setFormData({
      id: undefined,
      name: '',
      role: '',
      email: '',
      phone: '',
      departmentId: '',
      hireDate: new Date().toISOString().split('T')[0],
      active: true,
      avatarUrl: ''
    });
  };

  const filteredEmployees = employees.filter(e => {
    const matchesName = e.name.toLowerCase().includes(filterText.toLowerCase()) || 
                        e.role.toLowerCase().includes(filterText.toLowerCase());
    const matchesDept = filterDept ? e.departmentId === filterDept : true;
    return matchesName && matchesDept;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 animate-fade-in">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-800">Colaboradores</h2>
          <p className="text-slate-500 text-sm">Gerencie sua equipe e perfis.</p>
        </div>
        <button 
          onClick={() => { resetForm(); setIsModalOpen(true); }}
          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-medium shadow-sm flex items-center gap-2 transition-colors"
        >
          <i className="fa-solid fa-user-plus"></i> Novo Colaborador
        </button>
      </div>

      {/* Filters */}
      <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row gap-4">
        <div className="flex-1 relative">
          <i className="fa-solid fa-search absolute left-3 top-3 text-slate-400"></i>
          <input 
            type="text" 
            placeholder="Buscar por nome ou cargo..." 
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
          />
        </div>
        <div className="w-full md:w-64">
           <select 
            value={filterDept}
            onChange={(e) => setFilterDept(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="">Todos os Setores</option>
            {departments.map(d => (
              <option key={d.id} value={d.id}>{d.name} ({getBranchName(d.id)})</option>
            ))}
          </select>
        </div>
      </div>

      {/* Grid List */}
      {filteredEmployees.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-xl border border-slate-200 border-dashed">
          <div className="w-16 h-16 bg-slate-50 text-slate-400 rounded-full flex items-center justify-center mx-auto mb-4 text-2xl">
            <i className="fa-solid fa-users-slash"></i>
          </div>
          <h3 className="text-slate-600 font-medium">Nenhum colaborador encontrado</h3>
          <p className="text-slate-400 text-sm">Ajuste os filtros ou cadastre alguém.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {filteredEmployees.map(emp => (
            <div key={emp.id} className="relative">
              <LockOverlay isPro={isPro} message="Edição bloqueada no modo Free">
                <div 
                  onClick={() => isPro && handleEdit(emp)}
                  className="bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col cursor-pointer hover:border-blue-300 group h-full"
                >
                  <div className="p-6 flex flex-col items-center text-center border-b border-slate-100 relative">
                    <div className="absolute top-4 left-4">
                      <div className={`w-3 h-3 rounded-full ${emp.active ? 'bg-green-500' : 'bg-red-400'}`}></div>
                    </div>
                    <div className="w-20 h-20 rounded-full mb-3 p-1 border-2 border-slate-100 bg-slate-50 overflow-hidden">
                      <img src={emp.avatarUrl} alt={emp.name} className="w-full h-full object-cover rounded-full" />
                    </div>
                    <h3 className="font-bold text-slate-800 text-lg leading-tight mb-1">{emp.name}</h3>
                    <p className="text-sm text-slate-500 font-medium mb-3">{emp.role}</p>
                    <span className={`text-xs px-2 py-1 rounded-full font-medium ${getDeptColor(emp.departmentId)}`}>
                      {getDeptName(emp.departmentId)}
                    </span>
                  </div>
                  <div className="p-4 bg-slate-50 flex items-center justify-between text-xs text-slate-500 mt-auto">
                    <div className="flex items-center gap-1">
                      <i className="fa-regular fa-calendar"></i>
                      <span>{new Date(emp.hireDate).toLocaleDateString('pt-BR')}</span>
                    </div>
                    <button 
                      onClick={(e) => { e.stopPropagation(); handleDelete(emp.id); }}
                      className="text-slate-300 hover:text-red-500 transition-colors p-1"
                      title="Excluir Colaborador"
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

      {/* Modal Form - USANDO DRAG SCROLL CONTAINER */}
      <Modal 
        isOpen={isModalOpen} 
        onClose={() => setIsModalOpen(false)} 
        title={formData.id ? 'Editar Colaborador' : 'Novo Colaborador'}
      >
        <div className="space-y-4">
          
          <div className="flex items-center gap-4 bg-slate-50 p-4 rounded-lg border border-slate-200">
             <div className="w-16 h-16 rounded-full bg-slate-200 border-2 border-white shadow-sm overflow-hidden flex-shrink-0">
               {formData.avatarUrl ? (
                 <img src={formData.avatarUrl} alt="Preview" className="w-full h-full object-cover" />
               ) : (
                 <div className="w-full h-full flex items-center justify-center text-slate-400">
                   <i className="fa-solid fa-user"></i>
                 </div>
               )}
             </div>
             <div className="flex-1">
               <p className="text-xs text-slate-500 mb-2">Escolha o estilo do perfil:</p>
               <div className="flex gap-2">
                 {aiClient && (
                    <button 
                      onClick={handleGenerateAvatar}
                      disabled={isGeneratingAI || !formData.role}
                      className={`flex-1 py-1.5 text-xs font-medium rounded border transition-colors flex items-center justify-center gap-1
                        ${isGeneratingAI ? 'bg-slate-100 text-slate-400' : 'bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100'}
                      `}
                    >
                      {isGeneratingAI ? <i className="fa-solid fa-spinner fa-spin"></i> : <i className="fa-solid fa-wand-magic-sparkles"></i>}
                      Gerar com IA
                    </button>
                 )}
                 <button 
                    onClick={handleUseDiceBear}
                    disabled={!formData.name}
                    className="flex-1 py-1.5 bg-white text-slate-600 border border-slate-200 rounded text-xs font-medium hover:bg-slate-50"
                 >
                   Padrão
                 </button>
               </div>
             </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
             <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Nome Completo</label>
              <input 
                name="name"
                type="text" 
                value={formData.name}
                onChange={handleInputChange}
                onBlur={handleUseDiceBear}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Ex: João da Silva"
              />
            </div>
            
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Cargo</label>
              <input 
                name="role"
                type="text" 
                value={formData.role}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="Ex: Analista"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
              <label className="block text-sm font-medium text-slate-700 mb-1">Data de Admissão</label>
              <input 
                name="hireDate"
                type="date" 
                value={formData.hireDate}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-600"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-sm font-medium text-slate-700 mb-1">Setor / Departamento</label>
              <select 
                name="departmentId"
                value={formData.departmentId}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Selecione...</option>
                {departments.map(d => (
                   <option key={d.id} value={d.id}>{d.name} - {getBranchName(d.id)}</option>
                ))}
              </select>
               {departments.length === 0 && (
                 <p className="text-xs text-red-500 mt-1">
                   <i className="fa-solid fa-triangle-exclamation mr-1"></i>
                   Nenhum setor cadastrado. Vá em Estrutura.
                 </p>
               )}
            </div>

            <div className="col-span-2 sm:col-span-1">
               <label className="block text-sm font-medium text-slate-700 mb-1">Email (Opcional)</label>
               <input 
                name="email"
                type="email" 
                value={formData.email}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="email@empresa.com"
              />
            </div>

            <div className="col-span-2 sm:col-span-1">
               <label className="block text-sm font-medium text-slate-700 mb-1">WhatsApp / Telefone</label>
               <input 
                name="phone"
                type="tel" 
                value={formData.phone}
                onChange={handleInputChange}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                placeholder="(11) 99999-9999"
              />
            </div>
            
            <div className="col-span-2 flex items-center gap-3 p-3 bg-slate-50 rounded-lg border border-slate-100 mt-2">
               <input 
                 type="checkbox"
                 id="active"
                 name="active"
                 checked={formData.active}
                 onChange={(e) => setFormData(prev => ({...prev, active: e.target.checked}))}
                 className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
               />
               <label htmlFor="active" className="text-sm text-slate-700 font-medium">Colaborador Ativo</label>
            </div>
          </div>

          <button 
            onClick={handleSave}
            className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-colors mt-4 shadow-md"
          >
            Salvar Colaborador
          </button>
        </div>
      </Modal>

    </div>
  );
};
