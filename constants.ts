
import { ProjectPhase, ProjectPhaseStatus } from './types';

export const APP_NAME = "Escala Pro+";

export const PROJECT_PHASES: ProjectPhase[] = [
  {
    id: 1,
    title: "Fase 1: Setup & Arquitetura",
    description: "Configuração do ambiente, estrutura de arquivos, definições de tipos e UI Shell.",
    details: [
      "Configuração do React + TypeScript + Tailwind.",
      "Definição da Arquitetura de Pastas (Clean Architecture simplificada).",
      "Criação do Layout Base (Sidebar, Header, Navigation).",
      "Apresentação do Plano de Desenvolvimento."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-layer-group"
  },
  {
    id: 2,
    title: "Fase 2: Estrutura Organizacional",
    description: "Cadastros base para o funcionamento do sistema.",
    details: [
      "CRUD de Matriz e Filiais.",
      "CRUD de Departamentos/Setores.",
      "Definição de Cidades e Locais de Trabalho."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-building"
  },
  {
    id: 3,
    title: "Fase 3: Gestão de Pessoas & AI Avatars",
    description: "Cadastro de colaboradores com enriquecimento via IA.",
    details: [
      "Cadastro completo (Matrícula, Cargo, Data Admissão).",
      "Integração Gemini Image: Geração de Avatares baseados no cargo.",
      "Listagem de funcionários com filtros."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-users"
  },
  {
    id: 4,
    title: "Fase 4: DNA da Escala (Configurações)",
    description: "Onde as regras do jogo são definidas.",
    details: [
      "Cadastro de Tipos de Dia (Trabalho, Folga, Férias) com Cores.",
      "Configuração de Turnos (Manhã, Tarde, Noite) com horários.",
      "Editor de Regras (5x1, 6x1, 12x36) personalizáveis."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-cogs"
  },
  {
    id: 5,
    title: "Fase 5: Motor de Cálculo Core",
    description: "O coração lógico do sistema.",
    details: [
      "Implementação do algoritmo de sequenciamento.",
      "Lógica de projeção de folgas perpétua.",
      "Aplicação de regras de rodízio de turnos."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-microchip"
  },
  {
    id: 6,
    title: "Fase 6: Visualização Matrix (Grade)",
    description: "A visão clássica de gestão.",
    details: [
      "Grid interativa: Funcionários (Y) x Dias (X).",
      "Renderização condicional baseada em Status/Cores.",
      "Navegação por períodos (Scroll infinito ou Paginação)."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-table-cells"
  },
  {
    id: 7,
    title: "Fase 7: Dashboard & Calendário",
    description: "Visão macro e detalhada dia-a-dia.",
    details: [
      "Calendário mensal interativo.",
      "View expandida do dia (Quem trabalha vs Quem folga).",
      "Indicadores rápidos (KPIs de cobertura)."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-calendar-days"
  },
  {
    id: 8,
    title: "Fase 8: Gestão de Ausências",
    description: "Lidando com a vida real.",
    details: [
      "Módulo de Férias (Validação de datas).",
      "Lançamento de Atestados e Licenças.",
      "Cálculo de impacto na cobertura da escala."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-umbrella-beach"
  },
  {
    id: 9,
    title: "Fase 9: Trocas e Conflitos",
    description: "Flexibilidade com controle.",
    details: [
      "Interface de Permuta (Func A <-> Func B).",
      "Sistema de Alerta de Conflitos (Ex: Dobra de turno proibida).",
      "Banco de Horas (Estimativa)."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-right-left"
  },
  {
    id: 10,
    title: "Fase 10: Gemini AI Copilot",
    description: "Inteligência Artificial aplicada ao WFM.",
    details: [
      "Chatbot para perguntas: 'Quem folga domingo?'",
      "Análise de Conflitos Avançada com Gemini Thinking.",
      "Sugestão inteligente de substitutos."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-wand-magic-sparkles"
  },
  {
    id: 11,
    title: "Fase 11: Voz & Acessibilidade",
    description: "Interação natural.",
    details: [
      "Comandos de voz para consultar escala (Live API).",
      "TTS: Leitura do briefing do dia para gestores."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-microphone"
  },
  {
    id: 12,
    title: "Fase 12: Relatórios & Exportação",
    description: "Saída de dados profissional.",
    details: [
      "Geração de PDF da escala mensal.",
      "Exportação para Excel.",
      "Resumo gerencial para diretoria."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-file-export"
  },
  {
    id: 13,
    title: "Fase 13: Polimento Mobile (PWA)",
    description: "Experiência nativa.",
    details: [
      "Ajustes finos de responsividade.",
      "Gestos (Swipe) para navegação.",
      "Instalação como App (Manifest)."
    ],
    status: ProjectPhaseStatus.COMPLETED,
    icon: "fa-solid fa-mobile-screen"
  }
];
