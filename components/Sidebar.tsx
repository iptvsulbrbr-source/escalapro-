
import React, { useState } from 'react';
import { APP_NAME } from '../constants';
import { UserSession } from '../types';

interface SidebarProps {
  currentView: string;
  onChangeView: (view: string) => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  user: UserSession | null;
}

interface MenuItemData {
  id: string;
  label: string;
  icon: string;
  view: string;
  requiresAdmin?: boolean;
}

interface MenuSection {
  id: string;
  title: string;
  items: MenuItemData[];
}

const MenuItem: React.FC<{ 
  icon: string; 
  label: string; 
  isActive: boolean; 
  onClick: () => void;
  isSubItem?: boolean 
}> = ({ icon, label, isActive, onClick, isSubItem = false }) => (
  <button
    onClick={onClick}
    className={`w-full flex items-center gap-3 px-4 py-3 text-sm font-medium transition-all duration-200 border-l-4
      ${isActive 
        ? 'bg-blue-50 text-blue-700 border-blue-600' 
        : 'text-slate-600 border-transparent hover:bg-slate-50 hover:text-slate-900'}
      ${isSubItem ? 'pl-4' : ''}
    `}
  >
    <i className={`${icon} w-5 text-center ${isActive ? 'text-blue-600' : 'text-slate-400'}`}></i>
    <span>{label}</span>
  </button>
);

export const Sidebar: React.FC<SidebarProps> = ({ currentView, onChangeView, isMobileOpen, onCloseMobile, user }) => {
  // Estado para controlar quais seções estão abertas
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    gestao: true,
    cadastros: true,
    dados: true,
    sistema: true
  });

  const toggleSection = (id: string) => {
    setOpenSections(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Definição da Estrutura do Menu
  const menuSections: MenuSection[] = [
    {
      id: 'gestao',
      title: 'Gestão',
      items: [
        { id: 'dash', label: 'Dashboard', icon: 'fa-solid fa-chart-pie', view: 'dashboard' },
        { id: 'matrix', label: 'Escala (Matrix)', icon: 'fa-solid fa-table-cells', view: 'matrix' },
        { id: 'dist', label: 'Distribuição', icon: 'fa-solid fa-calendar-check', view: 'distribution' },
        { id: 'bank', label: 'Banco de Horas', icon: 'fa-solid fa-clock-rotate-left', view: 'timebank' }, // NOVO ITEM
        { id: 'swaps', label: 'Trocas & Conflitos', icon: 'fa-solid fa-right-left', view: 'swaps' },
        { id: 'abs', label: 'Ausências/Férias', icon: 'fa-solid fa-umbrella-beach', view: 'absences' },
      ]
    },
    {
      id: 'cadastros',
      title: 'Cadastros',
      items: [
        { id: 'emp', label: 'Colaboradores', icon: 'fa-solid fa-users', view: 'employees' },
        { id: 'struct', label: 'Estrutura', icon: 'fa-solid fa-building', view: 'structure' },
        { id: 'rules', label: 'Turnos & Regras', icon: 'fa-solid fa-clock', view: 'rules' },
      ]
    },
    {
      id: 'dados',
      title: 'Inteligência & Dados',
      items: [
        { id: 'ai', label: 'AI Copilot', icon: 'fa-solid fa-wand-magic-sparkles', view: 'ai' },
        { id: 'rep', label: 'Relatórios', icon: 'fa-solid fa-file-export', view: 'reports' },
      ]
    },
    {
      id: 'sistema',
      title: 'Sistema',
      items: [
        { id: 'bkp', label: 'Backup', icon: 'fa-solid fa-cloud-arrow-up', view: 'backup' },
        { id: 'lic', label: 'Licença', icon: 'fa-solid fa-key', view: 'license' },
        { id: 'sup', label: 'Suporte', icon: 'fa-solid fa-headset', view: 'support' },
        { id: 'adm', label: 'Administrador', icon: 'fa-solid fa-user-shield', view: 'admin', requiresAdmin: true },
      ]
    }
  ];

  return (
    <>
      {/* Mobile Overlay */}
      {isMobileOpen && (
        <div 
          className="fixed inset-0 bg-black/50 z-20 lg:hidden animate-fade-in"
          onClick={onCloseMobile}
        />
      )}

      {/* Sidebar Container */}
      <aside className={`
        fixed lg:static inset-y-0 left-0 z-30 w-64 bg-white border-r border-slate-200 shadow-sm transform transition-transform duration-300 ease-in-out flex flex-col
        ${isMobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
      `}>
        {/* Header Logo */}
        <div className="h-16 flex items-center px-6 border-b border-slate-100 flex-shrink-0">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center mr-3 shadow-sm text-white">
             <i className="fa-solid fa-layer-group text-sm"></i>
          </div>
          <h1 className="text-xl font-bold text-slate-800 tracking-tight">{APP_NAME}</h1>
        </div>

        {/* Scrollable Menu Area */}
        <div className="flex-1 overflow-y-auto py-4 custom-scrollbar">
          
          {menuSections.map((section, index) => {
            // Check if section has any visible items (based on admin perm)
            const visibleItems = section.items.filter(item => !item.requiresAdmin || user?.isAdmin);
            if (visibleItems.length === 0) return null;

            const isOpen = openSections[section.id];

            return (
              <div key={section.id} className={index > 0 ? "mt-2" : ""}>
                {/* Section Header (Clickable) */}
                <button 
                  onClick={() => toggleSection(section.id)}
                  className="w-full flex items-center justify-between px-4 py-2 text-xs font-bold text-slate-400 uppercase tracking-wider hover:text-blue-600 hover:bg-slate-50 transition-colors group outline-none"
                >
                  <span>{section.title}</span>
                  <i className={`fa-solid fa-chevron-down transition-transform duration-300 text-[10px] 
                    ${isOpen ? 'rotate-0 text-blue-500' : '-rotate-90 text-slate-300 group-hover:text-blue-400'}
                  `}></i>
                </button>

                {/* Section Items (Collapsible) */}
                <div 
                  className={`overflow-hidden transition-all duration-300 ease-in-out
                    ${isOpen ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}
                  `}
                >
                  <div className="pb-2">
                    {visibleItems.map(item => (
                      <MenuItem 
                        key={item.id}
                        icon={item.icon}
                        label={item.label}
                        isActive={currentView === item.view}
                        onClick={() => { onChangeView(item.view); onCloseMobile(); }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

        </div>
        
        {/* Footer Info (Updated) */}
        <div className="p-4 border-t border-slate-100 text-[10px] text-slate-400 text-center leading-relaxed">
           <p>• Direitos reservados • Escala Pro+</p>
           <p className="mt-0.5">• Criado Por: Maicon Coutinho</p>
        </div>
      </aside>
    </>
  );
};
