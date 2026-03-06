
import React from 'react';
import { PROJECT_PHASES } from '../constants';
import { ProjectPhaseStatus } from '../types';

export const PlanView: React.FC = () => {
  const completedPhases = PROJECT_PHASES.filter(p => p.status === ProjectPhaseStatus.COMPLETED).length;
  const totalPhases = PROJECT_PHASES.length;
  const progress = (completedPhases / totalPhases) * 100;

  return (
    <div className="p-6 max-w-5xl mx-auto space-y-8 animate-fade-in">
      <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-100 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-blue-50 rounded-full -mr-32 -mt-32 opacity-50 blur-3xl"></div>
        <div className="relative z-10">
          <h2 className="text-3xl font-bold text-slate-900 mb-2">Plano de Execução</h2>
          <p className="text-slate-500 max-w-2xl mb-6">
            Roteiro estratégico para o desenvolvimento do <strong>Escala Pro+</strong>. 
            Dividido em fases modulares para garantir integridade lógica e escalabilidade.
          </p>
          
          <div className="flex items-center gap-4 mb-2">
            <span className="text-sm font-semibold text-blue-700 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">
              Status Atual: Fase 1
            </span>
            <span className="text-sm text-slate-400">
              {completedPhases} de {totalPhases} fases concluídas
            </span>
          </div>
          
          <div className="w-full bg-slate-100 rounded-full h-2.5">
            <div 
              className="bg-blue-600 h-2.5 rounded-full transition-all duration-1000 ease-out" 
              style={{ width: `${progress}%` }}
            ></div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {PROJECT_PHASES.map((phase) => (
          <div 
            key={phase.id}
            className={`
              group relative flex flex-col p-6 rounded-xl border transition-all duration-300 hover:shadow-md
              ${phase.status === ProjectPhaseStatus.COMPLETED 
                ? 'bg-white border-blue-200 shadow-sm' 
                : phase.status === ProjectPhaseStatus.IN_PROGRESS 
                  ? 'bg-white border-amber-200 ring-2 ring-amber-50' 
                  : 'bg-slate-50 border-slate-200 opacity-80 hover:opacity-100'}
            `}
          >
            <div className="flex items-start justify-between mb-4">
              <div className={`
                w-10 h-10 rounded-lg flex items-center justify-center text-lg
                ${phase.status === ProjectPhaseStatus.COMPLETED 
                  ? 'bg-blue-100 text-blue-600' 
                  : 'bg-slate-200 text-slate-500'}
              `}>
                <i className={phase.icon}></i>
              </div>
              <span className={`
                text-xs font-bold px-2 py-1 rounded uppercase tracking-wider
                ${phase.status === ProjectPhaseStatus.COMPLETED 
                  ? 'bg-green-100 text-green-700' 
                  : 'bg-slate-200 text-slate-500'}
              `}>
                {phase.status === ProjectPhaseStatus.COMPLETED ? 'Feito' : 'Pendente'}
              </span>
            </div>

            <h3 className="text-lg font-bold text-slate-800 mb-2 group-hover:text-blue-700 transition-colors">
              {phase.title}
            </h3>
            <p className="text-sm text-slate-600 mb-4 flex-grow">
              {phase.description}
            </p>

            <ul className="space-y-2 mt-auto">
              {phase.details.slice(0, 3).map((detail, idx) => (
                <li key={idx} className="flex items-start text-xs text-slate-500">
                  <i className="fa-solid fa-check mr-2 mt-0.5 text-slate-300"></i>
                  <span>{detail}</span>
                </li>
              ))}
            </ul>

            {phase.status !== ProjectPhaseStatus.COMPLETED && (
              <div className="mt-4 pt-4 border-t border-slate-100">
                <button className="w-full py-2 text-sm font-medium text-slate-400 bg-slate-100 rounded-lg cursor-not-allowed">
                  Aguardando
                </button>
              </div>
            )}
            
            {phase.status === ProjectPhaseStatus.COMPLETED && (
              <div className="mt-4 pt-4 border-t border-blue-50">
                 <button className="w-full py-2 text-sm font-medium text-blue-700 bg-blue-50 rounded-lg">
                  Concluído
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};
