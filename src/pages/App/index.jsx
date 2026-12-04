// IMPORTS ========================================================================
import './styles.css';
// ============================================================================
// IMPORTS DO REACT
// ============================================================================
// Biblioteca principal do React para construção de interfaces de usuário

// useState: Hook para gerenciar estado local de componentes
// useRef: Hook para criar referências mutáveis que persistem entre renders
// useEffect: Hook para executar efeitos colaterais (side effects) como chamadas de API, listeners, etc
// useMemo: Hook para memoizar valores computados e otimizar performance
// useCallback: Hook para memoizar funções e evitar re-criações desnecessárias
// memo: Higher-Order Component para memoizar componentes e evitar re-renders desnecessários
import React, { useState, useRef, useEffect, useMemo, useCallback } from 'react';

// ============================================================================
// GERAÇÃO DE IDs ÚNICOS E RENDERIZAÇÃO
// ============================================================================
// uuid: Gera identificadores únicos universais (UUID v4) para novos itens
import { v4 as uuidv4 } from 'uuid';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { Dialog } from '@capacitor/dialog';

// ============================================================================
// ÍCONES - LUCIDE REACT
// ============================================================================
// Biblioteca de ícones SVG modernos e leves utilizados em toda a interface
import {
    Box, Scissors, User, ArrowRightLeft, X, Search, MapPin, Info, Tag,
    PenTool, RefreshCw, Check, ChevronLeft, ChevronRight
} from 'lucide-react';
import LoadingFiber from '../../components/loadingfiber';

// ============================================================================
// IMPORTS DE ARQUIVOS DO PROJETO
// ============================================================================

// Constantes e Tipos de Itens
// ITEM_TYPES: Define todos os tipos de equipamentos (POP, CEO, CTO, SPLITTER, DIO, etc)
import { ITEM_TYPES } from '../../config/constants';

// Funções Utilitárias
// findConnection: Busca conexões específicas entre itens e portas
// downloadKML: Exporta projeto para formato KML (Google Earth)
// parseKMLImport: Importa e processa arquivos KML
// analyzeDuplicates: Detecta e analisa itens duplicados na importação
import { findConnection, downloadKML, parseKMLImport, analyzeDuplicates } from '../../utils';

// Sistema de Backup
// generateBackupFile: Cria arquivo de backup completo do projeto
// restoreFromBackup: Restaura projeto a partir de arquivo de backup
import { generateBackupFile, restoreFromBackup } from '../../utils/backupSystem';
import JSZip from 'jszip';

// ============================================================================
// COMPONENTES - AUTENTICAÇÃO E MODAIS
// ============================================================================

// Tela de Login/Registro
import AuthScreen from '../AuthScreen';

// Modais de Gerenciamento de Itens
import AddSlotModal from '../../components/modals/AddSlotModal'; // Adicionar slots em DIO/OLT
import AlertModal from '../../components/modals/AlertModal'; // Diálogos de alerta simples
import ConfirmModal from '../../components/modals/ConfirmModal'; // Confirmações de ações destrutivas
import ItemModal from '../../components/modals/ItemModal'; // Modal unificado de criação e edição de itens
import Dock from '../../components/Dock'; // Barra de ferramentas inferior
import DuplicatesModal from '../../components/modals/DuplicatesModal'; // Tratamento de duplicatas na importação
import FixConnectionsModal from '../../components/modals/FixConnectionsModal'; // Correção de conexões na importação
import ImportModal from '../../components/modals/ImportModal'; // Configuração de importação KML
import InfoModal from '../../components/modals/InfoModal'; // Exibição de informações gerais
import NodeColorsModal from '../../components/modals/NodeColorsModal'; // Configuração de cores padrão de nós
import NotesModal from '../../components/modals/NotesModal'; // Edição de notas de itens
import PhotoGalleryModal from '../../components/modals/PhotoGalleryModal'; // Galeria de fotos de itens
import ProjectManagerModal from '../../components/modals/ProjectManagerModal'; // Gerenciador de projetos
import ReportModal from '../../components/modals/ReportModal'; // Geração de relatórios
import SettingsModal from '../../components/modals/SettingsModal'; // Configurações gerais
import BackupModal from '../../components/modals/BackupModal'; // Novo modal de seleção de projetos para salvar
import KMLExportModal from '../../components/modals/KMLExportModal'; // Modal de seleção de projetos para exportar KML
import StandardsModal from '../../components/modals/StandardModal'; // Padrões de cores de cabos
import TraceModal from '../../components/modals/TraceModal'; // Rastreamento de sinal óptico
import AreaModal from '../../components/modals/AreaModal'; // Novo modal de Área
import DetailPanel from '../DetailPanel'; // Painel lateral de detalhes
import { LoadScreen } from '../../components/LoadScreen';
import { InitialSplashScreen } from '../../components/InitialSplashScreen';
import { ModalPortal, hasOpenModals, useBackHandler } from '../../components/ModalPortal';
import { DS, cn } from '../../theme/designSystem';
import InstallPwaPopup from '../../components/InstallPwaPopup';
import MapExplorerPanel from '../../components/MapExplorerPanel';
import ProjectTagsModal from '../../components/modals/ProjectTagsModal';

// ============================================================================
// FIREBASE - AUTENTICAÇÃO E BANCO DE DADOS
// ============================================================================
import { auth, db, storage } from '../../config/firebaseConfig';
import { onAuthStateChanged, signOut, updateProfile, updatePassword, deleteUser } from "firebase/auth";
import {
    collection, doc, setDoc, deleteDoc, onSnapshot, query, writeBatch, getDoc, updateDoc, getDocs,
    addDoc, where, deleteField
} from "firebase/firestore";
import { ref, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { syncUserProfile } from '../../hooks/useUserInfo';

// ============================================================================
// COMPONENTES ADICIONAIS
// ============================================================================
import FiberMap from '../FiberMap'; // Componente de mapa com Leaflet
import GenericModal from '../../components/modals/GenericModal'; // Modal genérico para itens simples
import { useProjectNotifications } from '../../hooks/useProjectNotifications';
import { usePushNotifications } from '../../hooks/usePushNotifications';
import { ProfileModal } from '../../components/modals/ProfileModal';
// FIM IMPORTS ========================================================================


// FUNCOES ========================================================================

// Componente Input otimizado para não "comer" letras durante digitação rápida
const DebouncedInput = ({ value, onChange, ...props }) => {
    const [localValue, setLocalValue] = useState(value);

    // Ref para blindar a digitação. Impede que o estado atrasado do pai sobrescreva o que o usuário está digitando agora.
    const isTyping = useRef(false);
    const lastSentValue = useRef(value);

    // Sincroniza se o pai mudar o valor externamente (ex: usuário clicou no X para limpar a busca)
    // A trava 'isTyping' garante que a sua digitação não seja interrompida pelo render do mapa.
    useEffect(() => {
        if (!isTyping.current) {
            setLocalValue(value);
            lastSentValue.current = value;
        }
    }, [value]);

    // O verdadeiro "Freio" da digitação
    useEffect(() => {
        const handler = setTimeout(() => {
            isTyping.current = false; // Tempo suficiente passou, consideramos que a rajada de digitação pausou

            // Só avisa o pai se o valor realmente mudou e é diferente do último que enviamos
            if (localValue !== lastSentValue.current) {
                lastSentValue.current = localValue;
                onChange(localValue);
            }
        }, 350); // Aumentado para 350ms para garantir extrema fluidez antes de forçar o re-render do sistema

        return () => clearTimeout(handler);
    }, [localValue, onChange]);

    return (
        <input
            {...props}
            id='barra-de-busca'
            name='Barra de Busca'
            value={localValue}
            onChange={(e) => {
                isTyping.current = true; // Avisa que estamos ativamente digitando
                setLocalValue(e.target.value); // Atualiza instantaneamente a tela, sem engasgos
            }}
        />
    );
};
// FIM FUNCOES ========================================================================


// APP (PRINCIPAL) ========================================================================
const App = () => {
    // useState (ESTADOS)------------------------------------------------------------------------------------------------------------------------------------------
    // --- ESTADOS DE PROJETOS & COLABORAÇÃO ---
    // Hook customizado que gerencia convites, transferências e notificações

    const [tagManagementProject, setTagManagementProject] = useState(null); // Armazena o objeto do projeto focado
    const [projectTags, setProjectTags] = useState({}); // Cache de todas as tags visíveis
    const [selectedFilterTags, setSelectedFilterTags] = useState([]); // Array de nomes das tags para o filtro
    const [selectedFilterTypes, setSelectedFilterTypes] = useState([]); // Array de tipos de item para o filtro
    const [hiddenItemIds, setHiddenItemIds] = useState(() => new Set()); // Itens ocultados individualmente na sessão
    // 1. Controle de visibilidade e maximização do Explorador/Filtros do Mapa
    const [isFilterPanelOpen, setIsFilterPanelOpen] = useState(false);
    const [isExplorerMaximized, setIsExplorerMaximized] = useState(false);

    const [myProjects, setMyProjects] = useState([]);      // Projetos que EU criei

    // Configuração de tempo de expiração da sessão recente (6 horas).
    // Permite que ao minimizar o app no celular e voltar rapidamente, o usuário não perca o projeto de vista,
    // mas se passar muito tempo (ex: no dia seguinte), inicializa sem forçar o projeto antigo.
    const RECENT_SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

    // Função auxiliar para restaurar seleção recente de projetos SOMENTE após login verificado
    const restoreRecentProjectSelection = () => {
        try {
            const savedTime = localStorage.getItem('ftth_last_active_time');
            const savedProj = localStorage.getItem('ftth_active_project');
            const savedVisible = localStorage.getItem('ftth_visible_projects');

            if (savedTime) {
                const diff = Date.now() - parseInt(savedTime, 10);
                if (diff < RECENT_SESSION_TTL_MS) {
                    let list = [];
                    if (savedVisible) {
                        const parsed = JSON.parse(savedVisible);
                        if (Array.isArray(parsed)) list = parsed;
                    }
                    if (savedProj && !list.includes(savedProj)) {
                        list.push(savedProj);
                    }
                    setActiveProjectId(savedProj || null);
                    setVisibleProjectIds(list);
                    return;
                }
            }
            localStorage.removeItem('ftth_active_project');
            localStorage.removeItem('ftth_visible_projects');
        } catch {
            // Ignora erros de storage
        }
        setActiveProjectId(null);
        setVisibleProjectIds([]);
    };

    // O activeProjectId e visibleProjectIds iniciam vazios até que o usuário esteja autenticado
    const [activeProjectId, setActiveProjectId] = useState(null);  // O projeto "Caneta"
    const [visibleProjectIds, setVisibleProjectIds] = useState([]); // Os projetos "Olho"
    const hasRestoredFocusRef = useRef(false); // Flag para garantir foco automático apenas uma vez na restauração
    const [isProjectManagerOpen, setIsProjectManagerOpen] = useState(false); // Abre o modal de gerencia de projetos
    const [projectDataCache, setProjectDataCache] = useState({}); // Cache de dados separado por projeto: { [projectId]: { items: [], connections: [] } }
    const projectListenersRef = useRef(new Map()); // Map<projectId, unsubFunction[]> para manter listeners de projetos estáveis sem recriações desnecessárias

    // --- ESTADOS PARA CONTROLE DE CARREGAMENTO EM 2 FASES E FEEDBACK VISUAL ---
    const [isProjectsMetadataLoading, setIsProjectsMetadataLoading] = useState(false);
    const [splashMinTimeElapsed, setSplashMinTimeElapsed] = useState(false);
    const [loadingProgress, setLoadingProgress] = useState({
        stage: 'Iniciando sistema...',
        progress: 15,
        projectName: ''
    });
    const [bgSyncStatus, setBgSyncStatus] = useState({
        isSyncing: false,
        isCompleted: false,
        loadedCount: 0,
        totalCount: 0
    });
    const priorityProjectIdsRef = useRef(new Set());
    const bgQueueTimerRef = useRef(null);

    // --- ESTADOS PARA MULTI-USUÁRIO ---
    const [projectOwnerId, setProjectOwnerId] = useState(null); // Quem é o dono dos dados que estou vendo? //idDonoProjeto, definirIdDonoProjeto
    const [userRole, setUserRole] = useState('OWNER'); //funçãoDoUsuario, definirFunçãoDoUsuario

    const [user, setUser] = useState(null); //Usuario
    const [authLoading, setAuthLoading] = useState(true); // Controle de carregamento da autenticação
    // Hook customizado movido para cá (pois depende de 'user')
    const {
        incomingTransfers,
        sharedProjects,
        pendingInvites,
        outgoingInvites
    } = useProjectNotifications(user);
    // Hook de Push Notifications (FCM)
    usePushNotifications(user);

    const [items, setItems] = useState([]); //Itens - OLT, DIO, Splitter, etc...
    const [connections, setConnections] = useState([]); //Conexões de cabos em nós
    const [portLabels, setPortLabels] = useState({}); //Nome de Portas
    const [signalNames, setSignalNames] = useState({}); //Nomes de Sinais
    const [cableColorStandards, setCableColorStandards] = useState({}); //Padrao de cores dos cabos (definidos pelo usuario)
    const [nodeColorSettings, setNodeColorSettings] = useState({}); //Padrao de cores dos nós (definidos pelo usuario)
    const [favoriteColors, setFavoriteColors] = useState([]); //Cores favoritas (definidos pelo usuario)
    const [nodeColorsModalOpen, setNodeColorsModalOpen] = useState(false);
    const [areaModalConfig, setAreaModalConfig] = useState(null);
    const [previewAreaConfig, setPreviewAreaConfig] = useState(null);
    const [reportOpen, setReportOpen] = useState(false); //Modal Relatório
    const [clientWizard, setClientWizard] = useState({ step: null, data: {} });
    const [photoModalData, setPhotoModalData] = useState(null); //Modal fotos
    const [uploadingPhoto, setUploadingPhoto] = useState(false); //Janela de importar fotos 
    const [slotModalConfig, setSlotModalConfig] = useState(null); //Modal de configuração de slots (Card de DIO ou OLT)
    const [splitModalData, setSplitModalData] = useState(null); //Seccionar cabo
    const [traceModalData, setTraceModalData] = useState(null); //Rastreio de sinal
    const [newClientPosition, setNewClientPosition] = useState(null); //Posição de novo cliente
    const [isLoading, setIsLoading] = useState(false);  //Está carregando dados pós-login?
    const [isBackupModalOpen, setIsBackupModalOpen] = useState(false); // Modal de Salvar Backup
    const [isKMLExportModalOpen, setIsKMLExportModalOpen] = useState(false); // Modal de Exportar KML
    const [kmlExportInitialMode, setKmlExportInitialMode] = useState(null); // 'FULL' | 'VISIBLE' | null (automático)

    // --- ESTADOS DE INTERFACE ---
    const [pendingConn, setPendingConn] = useState(null); //Conexao pendente
    const [detailId, setDetailId] = useState(null);
    const [rightDrawerId, setRightDrawerId] = useState(null); // Mantém Cabo/POP/CTO/CEO/Torre montado durante a animação de saída pela direita
    const [isNodePanelMaximized, setIsNodePanelMaximized] = useState(false); // Expande lateralmente POP/CTO/CEO/Torre no desktop

    const [modalConfig, setModalConfig] = useState(null); //Define se o creationModal está trabalhando com nós, cabos ou itens
    const [editModalConfig, setEditModalConfig] = useState(null); //Define se o modal de edição está trabalhando com nós, cabos ou itens
    const [infoModalConfig, setInfoModalConfig] = useState(null);
    const [confirmConfig, setConfirmConfig] = useState(null);
    const [alertConfig, setAlertConfig] = useState(null);

    const [standardsModalOpen, setStandardsModalOpen] = useState(false);
    const [interactionMode, setInteractionMode] = useState('SELECT');
    const [cableStartNode, setCableStartNode] = useState(null);
    // REF PARALELA: Mantém o valor atual de cableStartNode acessível
    // dentro de callbacks estáveis sem precisar de re-renders.
    const cableStartNodeRef = useRef(null);

    // Reset automático ao sair do modo DRAW_CABLE (troca de ferramenta)
    useEffect(() => {
        if (interactionMode !== 'DRAW_CABLE') {
            cableStartNodeRef.current = null;
            setCableStartNode(null);
        }
    }, [interactionMode]);
    const [nodeTypeToAdd, setNodeTypeToAdd] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [isProfileOpen, setIsProfileOpen] = useState(false); //Modal de perfil
    const [searchMode, setSearchMode] = useState('ITEMS'); // 'ITEMS' ou 'ADDRESS'
    const [flyToCoords, setFlyToCoords] = useState(null); // Coordenada para enviar ao mapa
    const [isSearchingAddr, setIsSearchingAddr] = useState(false); // Loading da busca
    const [userLocation, setUserLocation] = useState(null); // { lat, lng } — última localização conhecida (atualizada pelo botão "Onde estou")
    const [suggestions, setSuggestions] = useState([]); // Lista de endereços encontrados
    const [showSuggestions, setShowSuggestions] = useState(false); // Se a lista aparece ou não
    const [isDarkMode, setIsDarkMode] = useState(() => {
        const tema = localStorage.getItem('ftth_theme');
        return tema ? tema === 'dark' : true;
    });
    const [importModalData, setImportModalData] = useState(null); // Estado para controlar os dados da importação antes de salvar
    const [fixConnectionsData, setFixConnectionsData] = useState(null);
    const [duplicatesData, setDuplicatesData] = useState(null);    // Estado para controlar os conflitos de duplicidade
    const [tempCleanItems, setTempCleanItems] = useState([]);    // Precisamos guardar os itens "limpos" temporariamente enquanto o usuário decide sobre os "sujos"

    const [notesModalConfig, setNotesModalConfig] = useState(null);
    const [isSettingsOpen, setIsSettingsOpen] = useState(false);

    // Estados para Tela de Carregamento Global (Restauração .zip, Importação KML, Exportação)
    const [isProcessing, setIsProcessing] = useState(false);
    const [processingMessage, setProcessingMessage] = useState('');
    const [processingProgress, setProcessingProgress] = useState(null); // 0..100 ou null
    const isImportingKmlRef = useRef(false);

    // Estado para controlar o foco automático após o carregamento
    const [pendingFocusProjectId, setPendingFocusProjectId] = useState(null);




    // useRef (REFERENCIAS)------------------------------------------------------------------------------------------------------------------------------
    const backupInputRef = useRef(null); //Backup
    const fileInputRef = useRef(null); // KML/Fotos





    // useEffect (EFEITOS)---------------------------------------------------------------------------------------------------------------------
    // --- LISTENER DE AUTENTICAÇÃO ---
    const [unverifiedUser, setUnverifiedUser] = useState(null);

    // Duração mínima suave da tela de boot inicial (estilo Instagram) para evitar flicker
    useEffect(() => {
        const timer = setTimeout(() => {
            setSplashMinTimeElapsed(true);
        }, 450);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            setAuthLoading(false); // O carregamento da autenticação terminou

            if (currentUser && !currentUser.emailVerified) {
                // Conta autenticada mas com e-mail ainda não confirmado:
                // bloqueia entrada no app e evita carregar qualquer dado do usuário
                setUnverifiedUser(currentUser);
                setUser(null);
                setIsLoading(false);
                setIsProjectsMetadataLoading(false);
                return;
            }

            setUnverifiedUser(null);

            if (currentUser) {
                // Usuário autenticado e verificado: inicia a tela de carregamento pós-login (bandeja.svg + progresso)
                setLoadingProgress({ stage: 'Carregando seus projetos...', progress: 15, projectName: '' });
                setIsLoading(true);
                setIsProjectsMetadataLoading(true);
                restoreRecentProjectSelection();
                setUser(currentUser);
                // Sincroniza perfil do usuário no Firestore (para lookup dinâmico)
                syncUserProfile(currentUser);
            } else {
                // Não autenticado ou deslogado: limpa dados do usuário e não carrega nada em segundo plano
                setUser(null);
                setIsLoading(false);
                setIsProjectsMetadataLoading(false);
                setProjectOwnerId(null);
                setMyProjects([]);
                setItems([]);
                setConnections([]);
                setPortLabels({});
                setSignalNames({});
                setCableColorStandards({});
                setNodeColorSettings({});
                setFavoriteColors([]);
                setProjectTags({});
                setActiveProjectId(null);
                setVisibleProjectIds([]);
                localStorage.removeItem('ftth_active_project');
                localStorage.removeItem('ftth_visible_projects');
                localStorage.removeItem('ftth_last_active_time');
                localStorage.removeItem('ftth_map_view_state');
            }
        });

        return () => unsubscribe();
    }, []);

    // --- DEEP LINKING (GEO INTENTS) ---
    useEffect(() => {
        CapacitorApp.addListener('appUrlOpen', data => {
            console.log('App opened with URL:', data.url);

            try {
                // Formatos esperados:
                // 1. geo:lat,lng
                // 2. https://maps.google.com/?q=lat,lng
                // 3. https://www.google.com/maps/search/?api=1&query=lat,lng

                let lat = null;
                let lng = null;

                if (data.url.startsWith('geo:')) {
                    // geo:-23.123,-46.123
                    // Remover prefixo e parâmetros extras se houver (ex: ?z=10)
                    const coordsPart = data.url.split(':')[1].split('?')[0];
                    const coords = coordsPart.split(',');
                    lat = parseFloat(coords[0]);
                    lng = parseFloat(coords[1]);
                } else if (data.url.includes('google.com')) {
                    const url = new URL(data.url);
                    const q = url.searchParams.get('q') || url.searchParams.get('query');
                    if (q) {
                        const parts = q.split(',');
                        if (parts.length >= 2) {
                            lat = parseFloat(parts[0]);
                            lng = parseFloat(parts[1]);
                        }
                    }
                }

                if (lat && lng && !isNaN(lat) && !isNaN(lng)) {
                    // Voa para a coordenada recebida via Deep Link
                    setFlyToCoords({ coords: [lat, lng], id_solicitacao: Date.now() });

                    // Feedback visual temporário (opcional, pode ser um toast)
                    // alert(`Navegando para: ${lat}, ${lng}`);
                }
            } catch (error) {
                console.error('Erro ao processar Deep Link:', error);
            }
        });
    }, []);

    // --- TEMA LIGHT/DARK ---
    useEffect(() => {
        if (isDarkMode) { document.documentElement.classList.add('dark'); localStorage.setItem('ftth_theme', 'dark'); }
        else { document.documentElement.classList.remove('dark'); localStorage.setItem('ftth_theme', 'light'); }
    }, [isDarkMode]);

    // Sincroniza alternância de tema disparada por subcomponentes (ex.: Bancada de Conexões)
    useEffect(() => {
        const handleExternalTheme = (e) => {
            if (typeof e?.detail?.isDark === 'boolean') {
                setIsDarkMode(e.detail.isDark);
            }
        };
        window.addEventListener('ftth-theme-change', handleExternalTheme);
        return () => window.removeEventListener('ftth-theme-change', handleExternalTheme);
    }, []);

    // --- PERSISTÊNCIA DE SESSÃO RECENTE DO PROJETO (PROTEÇÃO CONTRA RELOAD EM MOBILE) ---
    // 1. Salva activeProjectId e atualiza timestamp de atividade (apenas com usuário logado)
    useEffect(() => {
        if (!user) return;
        try {
            if (activeProjectId) {
                localStorage.setItem('ftth_active_project', activeProjectId);
                localStorage.setItem('ftth_last_active_time', Date.now().toString());
            } else {
                localStorage.removeItem('ftth_active_project');
            }
        } catch (e) {
            console.error('Erro ao persistir activeProjectId:', e);
        }
    }, [activeProjectId, user]);

    // 2. Salva visibleProjectIds e atualiza timestamp de atividade (apenas com usuário logado)
    useEffect(() => {
        if (!user) return;
        try {
            if (visibleProjectIds && visibleProjectIds.length > 0) {
                localStorage.setItem('ftth_visible_projects', JSON.stringify(visibleProjectIds));
                localStorage.setItem('ftth_last_active_time', Date.now().toString());
            } else {
                localStorage.removeItem('ftth_visible_projects');
            }
        } catch (e) {
            console.error('Erro ao persistir visibleProjectIds:', e);
        }
    }, [visibleProjectIds, user]);

    // 3. Atualiza timestamp quando o aplicativo é minimizado no celular (PageHide / VisibilityChange)
    useEffect(() => {
        const updateActivityTimestamp = () => {
            if (activeProjectId || (visibleProjectIds && visibleProjectIds.length > 0)) {
                try {
                    localStorage.setItem('ftth_last_active_time', Date.now().toString());
                } catch (_) { }
            }
        };

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                updateActivityTimestamp();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pagehide', updateActivityTimestamp);

        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pagehide', updateActivityTimestamp);
        };
    }, [activeProjectId, visibleProjectIds]);

    // 4. Reconecta o dono do projeto (projectOwnerId) e garante visibilidade quando os metadados dos projetos chegam
    useEffect(() => {
        const allAvailable = [...myProjects, ...sharedProjects];
        if (!activeProjectId || allAvailable.length === 0) return;

        const currentActive = allAvailable.find(p => p.id === activeProjectId);
        if (currentActive) {
            setProjectOwnerId(currentActive.ownerId);

            // Garante que o projeto ativo esteja na lista de visíveis
            setVisibleProjectIds(prev => prev.includes(activeProjectId) ? prev : [...prev, activeProjectId]);

            // Se ainda não centralizou após restauração de sessão, foca automaticamente nele apenas se NÃO houver coordenada salva recente
            if (!hasRestoredFocusRef.current) {
                hasRestoredFocusRef.current = true;
                const hasSavedView = (() => {
                    try {
                        const raw = localStorage.getItem('ftth_map_view_state');
                        if (!raw) return false;
                        const data = JSON.parse(raw);
                        if (!data || !data.lat || !data.lng || !data.zoom) return false;
                        if (Math.abs(data.lat) < 0.001 && Math.abs(data.lng) < 0.001) return false;
                        const age = Date.now() - (data.timestamp || 0);
                        return age < (6 * 60 * 60 * 1000); // 6 horas
                    } catch {
                        return false;
                    }
                })();

                if (!hasSavedView) {
                    setPendingFocusProjectId(currentActive.id);
                }
            }
        } else if (!isProjectsMetadataLoading) {
            // Se os metadados carregaram e o projeto não existe mais (excluído ou desvinculado)
            setActiveProjectId(null);
            localStorage.removeItem('ftth_active_project');
        }
    }, [activeProjectId, myProjects, sharedProjects, isProjectsMetadataLoading]);

    // CARREGAMENTO INICIAL E GERENCIAMENTO DE PROJETOS
    useEffect(() => {
        if (!user) {
            setIsProjectsMetadataLoading(false);
            return; // Só roda se estiver logado
        }

        setIsProjectsMetadataLoading(true);

        // A. Carregar MEUS Projetos
        const myProjectsRef = collection(db, `artifacts/ftth-production/users/${user.uid}/projects`);
        const unsubMyProjects = onSnapshot(myProjectsRef, async (snap) => {
            const list = snap.docs.map(d => ({
                id: d.id,
                ...d.data(),
                ownerId: user.uid,
                role: 'OWNER'
            }));

            setMyProjects(list);
            setIsProjectsMetadataLoading(false);
        }, (error) => {
            console.error('Erro ao carregar projetos do usuário:', error);
            setIsProjectsMetadataLoading(false);
        });

        // B. Monitorar CONVITES e TRANSFERÊNCIAS (Agora via Hook useProjectNotifications)
        // ... Lógica movida para useProjectNotifications.js ...

        return () => {
            unsubMyProjects();
        };
    }, [user]); // Depende apenas do usuário logado

    // ============================================================================
    // CARREGAMENTO INTELIGENTE EM 2 FASES (ARQUITETURA DE INICIALIZAÇÃO RÁPIDA)
    // FASE 1: Conecta imediatamente os projetos prioritários (ativo / visíveis salvos)
    //         para liberar a Splash Screen em ~1s com feedback de progresso real.
    // FASE 2: Conecta e enfileira em segundo plano os projetos restantes em lotes
    //         de 2 a cada 250ms sem bloquear o thread da UI nem afogar o Firestore,
    //         mantendo a rede 100% contínua para cálculo de sinais.
    // ============================================================================
    useEffect(() => {
        if (!user) {
            if (bgQueueTimerRef.current) {
                clearInterval(bgQueueTimerRef.current);
                bgQueueTimerRef.current = null;
            }
            projectListenersRef.current.forEach(unsubs => unsubs.forEach(u => { try { u(); } catch (_) { } }));
            projectListenersRef.current.clear();
            setProjectDataCache({});
            setBgSyncStatus({ isSyncing: false, isCompleted: false, loadedCount: 0, totalCount: 0 });
            return;
        }

        const allAvailableProjects = [...myProjects, ...sharedProjects];
        const currentProjectIds = new Set(allAvailableProjects.map(p => p.id));

        // 1. Cancela listeners de projetos excluídos ou desvinculados
        for (const [pid, unsubs] of projectListenersRef.current.entries()) {
            if (!currentProjectIds.has(pid)) {
                unsubs.forEach(u => { try { u(); } catch (_) { } });
                projectListenersRef.current.delete(pid);
                setProjectDataCache(prev => {
                    const next = { ...prev };
                    delete next[pid];
                    return next;
                });
            }
        }

        // Se o usuário não tem nenhum projeto cadastrado (e a busca de metadados já terminou)
        if (!isProjectsMetadataLoading && allAvailableProjects.length === 0) {
            setLoadingProgress({ stage: 'Pronto', progress: 100, projectName: '' });
            setIsLoading(false);
            setBgSyncStatus({ isSyncing: false, isCompleted: true, loadedCount: 0, totalCount: 0 });
            return;
        }

        if (allAvailableProjects.length === 0) {
            return; // Aguardando metadados dos projetos
        }

        // 2. Determina projetos prioritários (o ativo e/ou os visíveis salvos; fallback no 1º)
        const priorityIds = new Set();
        if (activeProjectId && allAvailableProjects.some(p => p.id === activeProjectId)) {
            priorityIds.add(activeProjectId);
        }
        visibleProjectIds.forEach(id => {
            if (allAvailableProjects.some(p => p.id === id)) {
                priorityIds.add(id);
            }
        });
        if (priorityIds.size === 0 && allAvailableProjects.length > 0) {
            priorityIds.add(allAvailableProjects[0].id);
        }
        priorityProjectIdsRef.current = priorityIds;

        const GEOMETRY_ONLY_FIELDS = ['id', 'color', 'lat', 'lng', 'name', 'lastEditor', 'type', 'fromNode', 'toNode', 'waypoints', 'parentId', 'fiberCount', 'tags'];

        // Função para anexar listeners por projeto
        const attachProjectListener = (projMeta) => {
            const pid = projMeta.id;
            if (projectListenersRef.current.has(pid)) return;

            const targetOwnerId = projMeta.ownerId;
            const basePath = `artifacts/ftth-production/users/${targetOwnerId}/projects/${pid}`;
            const isRestricted = projMeta.permission === 'READ_ONLY_GEOMETRY';
            const projectUnsubs = [];

            const createListener = (colName, cacheKey) => {
                return onSnapshot(collection(db, `${basePath}/${colName}`), (snap) => {
                    let dataList = snap.docs.map(d => ({
                        id: d.id,
                        ...d.data(),
                        _projectId: pid
                    }));

                    if (isRestricted && cacheKey === 'items') {
                        dataList = dataList
                            .filter(item => item.type === 'CTO')
                            .map(item => {
                                const filtered = { _projectId: pid, _readOnly: true };
                                GEOMETRY_ONLY_FIELDS.forEach(field => {
                                    if (item[field] !== undefined) {
                                        filtered[field] = item[field];
                                    }
                                });
                                return filtered;
                            });
                    }

                    if (isRestricted && cacheKey === 'connections') {
                        dataList = [];
                    }

                    setProjectDataCache(prev => ({
                        ...prev,
                        [pid]: { ...prev[pid], [cacheKey]: dataList, _loaded: true }
                    }));
                }, (error) => {
                    console.error(`Erro ao sincronizar ${colName} do projeto ${pid}:`, error);
                });
            };

            projectUnsubs.push(createListener('items', 'items'));
            if (!isRestricted) {
                projectUnsubs.push(createListener('connections', 'connections'));
                projectUnsubs.push(createListener('settings', 'settings'));
            } else {
                // Perfil Ativação: escuta apenas settings/tags para permitir filtragem no mapa sem expor sinais/rótulos
                const unsubTags = onSnapshot(doc(db, `${basePath}/settings`, 'tags'), (snap) => {
                    const tagsSettings = snap.exists()
                        ? [{ id: 'tags', ...snap.data(), _projectId: pid }]
                        : [];
                    setProjectDataCache(prev => ({
                        ...prev,
                        [pid]: { ...prev[pid], settings: tagsSettings, _loaded: true }
                    }));
                }, (error) => {
                    console.error(`Erro ao sincronizar tags do projeto ${pid}:`, error);
                });
                projectUnsubs.push(unsubTags);
            }

            projectListenersRef.current.set(pid, projectUnsubs);
        };

        // FASE 1: Conecta projetos prioritários imediatamente
        const priorityProjects = allAvailableProjects.filter(p => priorityIds.has(p.id));
        const secondaryProjects = allAvailableProjects.filter(p => !priorityIds.has(p.id));

        const priorityName = priorityProjects.map(p => p.name).filter(Boolean).join(', ') || 'Principal';
        setLoadingProgress(prev => ({
            stage: 'Carregando topologia...',
            progress: Math.max(prev.progress, 40),
            projectName: priorityName
        }));

        priorityProjects.forEach(proj => attachProjectListener(proj));

        // FASE 2: Enfileira projetos secundários em background (2 a cada 250ms)
        if (bgQueueTimerRef.current) {
            clearInterval(bgQueueTimerRef.current);
            bgQueueTimerRef.current = null;
        }

        const unattachedSecondary = secondaryProjects.filter(p => !projectListenersRef.current.has(p.id));

        if (unattachedSecondary.length > 0) {
            setBgSyncStatus(prev => ({
                isSyncing: true,
                isCompleted: false,
                loadedCount: Object.keys(projectDataCache).filter(k => projectDataCache[k]?.items !== undefined).length,
                totalCount: allAvailableProjects.length
            }));

            let queueIndex = 0;
            bgQueueTimerRef.current = setInterval(() => {
                if (queueIndex >= unattachedSecondary.length) {
                    clearInterval(bgQueueTimerRef.current);
                    bgQueueTimerRef.current = null;
                    return;
                }
                const batch = unattachedSecondary.slice(queueIndex, queueIndex + 2);
                queueIndex += 2;
                batch.forEach(p => attachProjectListener(p));
            }, 250);
        }

        return () => {
            if (bgQueueTimerRef.current) {
                clearInterval(bgQueueTimerRef.current);
                bgQueueTimerRef.current = null;
            }
        };
    }, [user, myProjects, sharedProjects, isProjectsMetadataLoading]);

    // Limpeza de todos os listeners de projetos ao desmontar o componente
    useEffect(() => {
        return () => {
            if (bgQueueTimerRef.current) {
                clearInterval(bgQueueTimerRef.current);
                bgQueueTimerRef.current = null;
            }
            projectListenersRef.current.forEach(unsubs => unsubs.forEach(u => { try { u(); } catch (_) { } }));
            projectListenersRef.current.clear();
        };
    }, []);

    // Carrega CONFIGURAÇÕES GLOBAIS DO USUÁRIO (Cores, Padrões)
    // IMPORTANTE: Depende de `user` (não de `projectOwnerId`) pois essas configurações
    // pertencem ao usuário logado e devem estar disponíveis desde o login,
    // independentemente de qualquer projeto estar ativo.
    useEffect(() => {
        if (!user) return;

        // Caminho Global: users/{uid}/settings — sempre usa o UID do próprio usuário logado
        const globalSettingsRef = collection(db, `artifacts/ftth-production/users/${user.uid}/settings`);

        const unsubGlobal = onSnapshot(globalSettingsRef, (snap) => {
            let mergedColors = {};
            let mergedFavorites = [];
            let mergedStandards = {};

            snap.docs.forEach(doc => {
                const data = doc.data();

                if (doc.id === 'nodeColors') {
                    if (data.settings) {
                        mergedColors = { ...data.settings };
                    } else {
                        // Legado
                        const { id, _migrated, ...colors } = data;
                        mergedColors = { ...colors };
                    }
                    if (data.favorites && Array.isArray(data.favorites)) {
                        mergedFavorites = [...data.favorites];
                    }
                }
                if (doc.id === 'standards') {
                    const { id, _migrated, ...standards } = data;
                    mergedStandards = { ...standards };
                }
            });

            setNodeColorSettings(mergedColors);
            setFavoriteColors(mergedFavorites);
            setCableColorStandards(mergedStandards);
        });

        return () => unsubGlobal();

    }, [user]); // Depende do usuário logado — recarrega ao logar/deslogar

    // 3. Unifica e Processa o Cache (Topologia Completa da Rede para Sinais e Conexões)
    // Mantém todos os itens, conexões e configurações de sinal da rede completa acessíveis
    // para que a segmentação e propagação de sinal nunca sejam interrompidas por projetos ocultos.
    useEffect(() => {
        const allCachedProjects = Object.values(projectDataCache);

        // 1. Itens e Conexões de TODA a rede
        const allItems = allCachedProjects.flatMap(p => p?.items || []);
        const allConns = allCachedProjects.flatMap(p => p?.connections || []);

        setItems(allItems);
        setConnections(allConns);

        // 2. Processar Settings da rede completa (Sinais, PortLabels e Tags)
        let mergedSignals = {};
        let mergedPortLabels = {};
        let mergedTags = {}; // Objeto base para as tags

        allCachedProjects.forEach(projectData => {
            if (projectData.settings) {
                projectData.settings.forEach(doc => {
                    if (doc.id === 'signals') {
                        const { id, _migrated, _projectId, ...signals } = doc;
                        mergedSignals = { ...mergedSignals, ...signals };
                    }
                    if (doc.id === 'portLabels') {
                        const { id, _migrated, _projectId, ...labels } = doc;
                        mergedPortLabels = { ...mergedPortLabels, ...labels };
                    }
                    // --- Captura das Tags ---
                    if (doc.id === 'tags') {
                        const { id, _migrated, _projectId, ...tagsObj } = doc;

                        // BUSCA BLINDADA DO ID DO PROJETO
                        const safeProjectId = projectData.id || projectData.projectId || projectData._projectId || doc._projectId || _projectId;

                        if (!safeProjectId) {
                            console.warn("ALERTA DE SEGURANÇA: Não encontramos o ID do projeto para carimbar as tags. Verifique a estrutura:", projectData);
                        }

                        Object.values(tagsObj).forEach(t => {
                            if (typeof t === 'object' && t.id) {
                                mergedTags[t.id] = { ...t, _projectId: safeProjectId };
                            }
                        });
                    }
                });
            }
        });

        setSignalNames(mergedSignals);
        setPortLabels(mergedPortLabels);
        setProjectTags(mergedTags);

        // 3. FASE 1: Se todos os projetos prioritários já carregaram seus itens, fecha o splash screen
        const priorityIds = Array.from(priorityProjectIdsRef.current);
        const totalProjectsCount = myProjects.length + sharedProjects.length;

        if (priorityIds.length > 0) {
            const allPriorityReady = priorityIds.every(pid => projectDataCache[pid]?.items !== undefined);
            if (allPriorityReady) {
                setLoadingProgress(prev => ({
                    stage: 'Rede carregada com sucesso!',
                    progress: 100,
                    projectName: prev.projectName
                }));
                setIsLoading(false);
            } else {
                setLoadingProgress(prev => ({
                    stage: 'Recebendo elementos da rede...',
                    progress: Math.min(85, prev.progress + 15),
                    projectName: prev.projectName
                }));
            }
        } else if (totalProjectsCount === 0 && !isProjectsMetadataLoading) {
            setIsLoading(false);
        }

        // 4. FASE 2: Atualização do status de sincronização em segundo plano
        const loadedProjectsCount = Object.keys(projectDataCache).filter(pid => projectDataCache[pid]?.items !== undefined).length;
        const hasBackgroundProjects = totalProjectsCount > priorityIds.length;

        if (totalProjectsCount > 0 && loadedProjectsCount >= totalProjectsCount) {
            setBgSyncStatus({
                isSyncing: hasBackgroundProjects,
                isCompleted: true,
                loadedCount: totalProjectsCount,
                totalCount: totalProjectsCount
            });

            if (hasBackgroundProjects) {
                const hideTimer = setTimeout(() => {
                    setBgSyncStatus(prev => prev.isCompleted ? { ...prev, isSyncing: false } : prev);
                }, 2500);
                return () => clearTimeout(hideTimer);
            }
        } else if (hasBackgroundProjects) {
            setBgSyncStatus({
                isSyncing: true,
                isCompleted: false,
                loadedCount: loadedProjectsCount,
                totalCount: totalProjectsCount
            });
        }

    }, [projectDataCache, myProjects.length, sharedProjects.length, isProjectsMetadataLoading]);

    // Itens de topo (mapa) pertencentes apenas aos projetos atualmente visíveis (obedece o "olho" do projeto)
    const visibleProjectMapItems = useMemo(() => {
        if (!items || !Array.isArray(items)) return [];
        return items.filter(item => {
            if (item.parentId) return false;
            if (item._projectId && !visibleProjectIds.includes(item._projectId)) return false;
            return true;
        });
    }, [items, visibleProjectIds]);

    // DERIVAÇÕES DE ITENS E CONEXÕES VISÍVEIS
    // Filtra para o Mapa apenas os itens de projetos ativos (com "olho" aberto), tipos, tags e visibilidade individual
    const visibleItems = useMemo(() => {
        if (!items || !Array.isArray(items)) return [];

        return items.filter(item => {
            // 1. Filtro de Visibilidade por Projeto (O Olhinho do Projeto)
            if (item._projectId && !visibleProjectIds.includes(item._projectId)) {
                return false;
            }

            // 2. Filtro de Visibilidade Individual (olhinho por item no Explorador)
            if (hiddenItemIds.size > 0 && hiddenItemIds.has(item.id)) {
                return false;
            }

            // 3. Filtro por Tipo de Item (CTO, CEO, CABLE, AREA, etc.)
            if (selectedFilterTypes.length > 0 && !selectedFilterTypes.includes(item.type)) {
                return false;
            }

            // 4. Lógica do Filtro de Tags (combinado com Tipo via AND)
            if (selectedFilterTags.length > 0) {
                const itemTagNames = (item.tags || [])
                    .map(tId => projectTags[tId]?.name)
                    .filter(Boolean);

                if (!itemTagNames.some(name => selectedFilterTags.includes(name))) {
                    return false;
                }
            }
            return true; // Passou em todos os filtros
        });
    }, [items, visibleProjectIds, hiddenItemIds, selectedFilterTypes, selectedFilterTags, projectTags]);

    /**
     * Derivação das conexões visíveis no mapa.
     * Filtra conexões pertencentes aos projetos visíveis para renderização visual leve.
     */
    const visibleConnections = useMemo(() => {
        if (!connections || !Array.isArray(connections)) return [];

        return connections.filter(conn => {
            // Se a conexão tem _projectId e o projeto NÃO está visível, oculta do mapa
            if (conn._projectId && !visibleProjectIds.includes(conn._projectId)) {
                return false;
            }
            return true;
        });
    }, [connections, visibleProjectIds]);

    /**
     * Derivação das tags pertencentes apenas aos projetos atualmente visíveis no mapa.
     * Mantém projectTags completo para gerenciamento/edição, mas exibe no filtro apenas tags de projetos visíveis.
     */
    const visibleProjectTags = useMemo(() => {
        if (!projectTags || visibleProjectIds.length === 0) return {};

        const filtered = {};
        Object.entries(projectTags).forEach(([tagId, tag]) => {
            if (tag?._projectId && visibleProjectIds.includes(tag._projectId)) {
                filtered[tagId] = tag;
            }
        });
        return filtered;
    }, [projectTags, visibleProjectIds]);

    // Remove automaticamente tags selecionadas no filtro caso o projeto dono deixe de estar visível
    useEffect(() => {
        if (selectedFilterTags.length === 0) return;
        const availableNames = new Set(Object.values(visibleProjectTags).map(t => t.name));
        setSelectedFilterTags(prev => {
            const next = prev.filter(name => availableNames.has(name));
            return next.length === prev.length ? prev : next;
        });
    }, [visibleProjectTags]);

    // Remove automaticamente tipos selecionados no filtro caso não existam mais nos projetos visíveis
    useEffect(() => {
        if (selectedFilterTypes.length === 0) return;
        const availableTypes = new Set(visibleProjectMapItems.map(i => i.type));
        setSelectedFilterTypes(prev => {
            const next = prev.filter(type => availableTypes.has(type));
            return next.length === prev.length ? prev : next;
        });
    }, [visibleProjectMapItems]);

    // Calcula coordenadas de foco no mapa para Nós, Cabos (ponto médio) e Áreas (centroide)
    const getItemFocusCoords = useCallback((targetItem) => {
        if (!targetItem) return null;

        if (targetItem.lat != null && targetItem.lng != null) {
            return [Number(targetItem.lat), Number(targetItem.lng)];
        }

        if (targetItem.type === 'CABLE') {
            const pts = [];
            const nodeA = items.find(i => i.id === targetItem.fromNode);
            const nodeB = items.find(i => i.id === targetItem.toNode);
            if (nodeA?.lat != null && nodeA?.lng != null) pts.push([Number(nodeA.lat), Number(nodeA.lng)]);
            if (Array.isArray(targetItem.waypoints)) {
                targetItem.waypoints.forEach(wp => {
                    if (Array.isArray(wp) && wp.length >= 2) pts.push([Number(wp[0]), Number(wp[1])]);
                    else if (wp?.lat != null && wp?.lng != null) pts.push([Number(wp.lat), Number(wp.lng)]);
                });
            }
            if (nodeB?.lat != null && nodeB?.lng != null) pts.push([Number(nodeB.lat), Number(nodeB.lng)]);
            if (pts.length === 0) return null;
            if (pts.length === 1) return pts[0];
            // Ponto médio ao longo da polilinha
            const midIdx = Math.floor((pts.length - 1) / 2);
            const a = pts[midIdx];
            const b = pts[Math.min(midIdx + 1, pts.length - 1)];
            return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        }

        if (targetItem.type === 'AREA' && Array.isArray(targetItem.positions) && targetItem.positions.length > 0) {
            let sumLat = 0;
            let sumLng = 0;
            let count = 0;
            targetItem.positions.forEach(p => {
                const lat = Array.isArray(p) ? Number(p[0]) : Number(p?.lat);
                const lng = Array.isArray(p) ? Number(p[1]) : Number(p?.lng);
                if (!Number.isNaN(lat) && !Number.isNaN(lng)) {
                    sumLat += lat;
                    sumLng += lng;
                    count++;
                }
            });
            if (count > 0) return [sumLat / count, sumLng / count];
        }

        return null;
    }, [items]);

    const handleFlyToMapItem = useCallback((targetItem) => {
        const coords = getItemFocusCoords(targetItem);
        if (!coords) {
            openAlert("Sem coordenadas", "Este item não possui localização definida no mapa.");
            return;
        }
        setFlyToCoords({ coords, id_solicitacao: Date.now() });
    }, [getItemFocusCoords]);

    const toggleItemVisibility = useCallback((itemId) => {
        setHiddenItemIds(prev => {
            const next = new Set(prev);
            if (next.has(itemId)) next.delete(itemId);
            else next.add(itemId);
            return next;
        });
    }, []);

    const setManyItemsVisibility = useCallback((itemIds, shouldHide) => {
        setHiddenItemIds(prev => {
            const next = new Set(prev);
            itemIds.forEach(id => {
                if (shouldHide) next.add(id);
                else next.delete(id);
            });
            return next;
        });
    }, []);

    const clearHiddenItems = useCallback(() => {
        setHiddenItemIds(new Set());
    }, []);

    // Função auxiliar: obtém a localização atual do usuário via GPS
    // Retorna { lat, lng } ou null se não conseguir (sem travar a busca)
    const getUserLocation = () => {
        return new Promise((resolve) => {
            if (!navigator.geolocation) return resolve(null);
            navigator.geolocation.getCurrentPosition(
                (pos) => {
                    const loc = { lat: pos.coords.latitude, lng: pos.coords.longitude };
                    setUserLocation(loc); // Atualiza o estado para uso futuro
                    resolve(loc);
                },
                () => resolve(userLocation), // Fallback: usa última localização conhecida
                { timeout: 3000, maximumAge: 60000 } // Cache de 1 min, timeout de 3s
            );
        });
    };

    // Busca Endereços (API) ou Itens (Local)
    useEffect(() => {
        // Se a busca estiver vazia, limpa sugestões
        if (!searchTerm || searchTerm.trim() === '') {
            setSuggestions([]);
            return;
        }

        const timer = setTimeout(async () => {

            // --- MODO 1: BUSCA DE ENDEREÇO (API) ---
            if (searchMode === 'ADDRESS') {
                if (searchTerm.length < 3) return;

                // Ignora se for coordenada
                if (/^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/.test(searchTerm)) {
                    setSuggestions([]);
                    return;
                }

                try {
                    const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN;
                    const loc = await getUserLocation();
                    const proximityParam = loc ? `&proximity=${loc.lng},${loc.lat}` : '';
                    const response = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(searchTerm)}.json?access_token=${mapboxToken}&limit=5&language=pt${proximityParam}`);
                    const data = await response.json();
                    const formatted = (data.features || []).map(f => ({
                        display_name: f.place_name,
                        lat: f.center[1],  // Mapbox retorna [lng, lat]
                        lon: f.center[0],
                        type: 'ADDRESS'
                    }));
                    setSuggestions(formatted);
                    setShowSuggestions(true);
                } catch (error) {
                    console.error("Erro no autocomplete:", error);
                }
            }

            // --- MODO 2: BUSCA DE ITENS (LOCAL) - OTIMIZADO ---
            else {
                const lowerTerm = searchTerm.toLowerCase();
                const results = [];
                const MAX_RESULTS = 50; // Limite de segurança

                // Usamos 'for...of' porque ele permite usar 'break' para PARAR o loop
                // O .filter() original era obrigado a ler a lista inteira até o fim
                for (const item of visibleItems) {
                    // Se já achamos 50 itens, PARA DE PROCURAR IMEDIATAMENTE.
                    // Isso evita travar o navegador processando milhares de itens.
                    if (results.length >= MAX_RESULTS) break;

                    if (item.name && item.name.toLowerCase().includes(lowerTerm)) {
                        results.push({
                            display_name: item.name,
                            type: 'ITEM',
                            data: item
                        });
                    }
                }

                setSuggestions(results);
                if (results.length > 0) setShowSuggestions(true);
            }
        }, 300); // <--- CORRIGIDO: 300ms (era 3000ms/3segundos)

        return () => clearTimeout(timer);
    }, [searchTerm, searchMode, visibleItems]);

    // Atalhos de teclado (desativados automaticamente quando há qualquer modal em primeiro plano)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (hasOpenModals()) return;
            // Verificação de segurança para inputs (para não atrapalhar digitação)
            const activeTag = document.activeElement.tagName;
            const isEditable = document.activeElement.isContentEditable;
            if (activeTag === 'INPUT' || activeTag === 'TEXTAREA' || activeTag === 'SELECT' || isEditable) {
                return;
            }

            // --- ATALHO 1: ESPAÇO (Ferramenta Seleção) ---
            if (e.code === 'Space' || e.key === ' ') {
                e.preventDefault();
                setInteractionMode('SELECT');
            }

            // --- ATALHO 2: "1" (Ferramenta POP) ---
            if (e.key === '1') {
                setInteractionMode('ADD_NODE');
                setNodeTypeToAdd("POP");
            }

            // --- ATALHO 3: "2" (Ferramenta CEO) ---
            if (e.key === '2') {
                setInteractionMode('ADD_NODE');
                setNodeTypeToAdd("CEO");
            }

            // --- ATALHO 4: "3" (Ferramenta CTO) ---
            if (e.key === '3') {
                setInteractionMode('ADD_NODE');
                setNodeTypeToAdd("CTO");
            }

            // --- ATALHO 5: "4" (Ferramenta Desenhar Cabo) ---
            if (e.key === '4') {
                setInteractionMode('DRAW_CABLE');
            }
        };

        window.addEventListener('keydown', handleKeyDown);

        return () => {
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, []);



    // COMPONENTES -----------

    // Lida com a seleção do arquivo de restauração de BackUp   
    const handleRestore = async (event) => {
        const file = event.target.files[0];
        if (!file) return;

        // Confirmação de Segurança
        openConfirm(
            "Restaurar Backup",
            "Restaurar um arquivo FTTH criará um novo projeto contendo os dados do arquivo.\n\n" +
            "Seus projetos atuais não serão afetados.",
            async () => {
                setIsProcessing(true);
                setProcessingMessage("Lendo arquivo de backup...");
                try {
                    let newProjectName = "Projeto Restaurado";
                    try {
                        const zip = new JSZip();
                        const loadedZip = await zip.loadAsync(file);
                        if (loadedZip.file("data.json")) {
                            const content = await loadedZip.file("data.json").async("string");
                            const parsed = JSON.parse(content);
                            if (parsed.meta && parsed.meta.projectName) {
                                newProjectName = parsed.meta.projectName + " (Restaurado)";
                            }
                        }
                    } catch (e) {
                        console.warn("Erro ao extrair nome do projeto do backup, usando padrao", e);
                    }

                    setProcessingMessage("Criando novo projeto...");

                    const projectOwner = projectOwnerId || user.uid;
                    const novoProjetoRef = await addDoc(collection(db, `artifacts/ftth-production/users/${projectOwner}/projects`), {
                        name: newProjectName,
                        createdAt: new Date().toISOString(),
                        updatedAt: new Date().toISOString(),
                    });

                    await restoreFromBackup(file, projectOwner, novoProjetoRef.id, (status, percent) => {
                        console.log(status);
                        setProcessingMessage(status);
                        if (typeof percent === 'number') setProcessingProgress(percent);
                    });

                    openAlert("Sucesso", `Projeto ${newProjectName} restaurado com sucesso! O sistema será recarregado.`);
                    setTimeout(() => window.location.reload(), 2000);
                } catch (error) {
                    console.error(error);
                    openAlert("Erro Crítico", "Falha ao restaurar arquivo. O arquivo selecionado pode estar corrompido.");
                } finally {
                    setIsProcessing(false);
                    setProcessingMessage("");
                    setProcessingProgress(null);
                    event.target.value = '';
                }
            }
        );
    };

    // Sugestão na barra de pesquisa com centralização no item
    const handleSelectSuggestion = (suggestion) => {
        // ATUALIZA O TEXTO DA BARRA
        setSearchTerm(suggestion.display_name);
        setSuggestions([]);
        setShowSuggestions(false);

        // CASO 1: É UM ENDEREÇO (MODO MAPA)
        if (suggestion.type === 'ADDRESS') {
            const lat = parseFloat(suggestion.lat);
            const lon = parseFloat(suggestion.lon);
            setFlyToCoords({ coords: [lat, lon], id_solicitacao: Date.now() });
        }

        // CASO 2: É UM ITEM (EQUIPAMENTO/CLIENTE)
        else if (suggestion.type === 'ITEM') {
            const rawItem = suggestion.data; // O item exato que foi clicado (ex: Splitter)
            let targetItem = rawItem;        // O item que vamos abrir na tela

            // LÓGICA DE REDIRECIONAMENTO:
            // Se o item tiver 'parentId', significa que ele está dentro de outro.
            // Nesse caso, devemos abrir o PAI, não o filho.
            if (rawItem.parentId) {
                const parent = items.find(i => i.id === rawItem.parentId);
                if (parent) {
                    targetItem = parent; // O alvo passa a ser o Pai (ex: POP, CTO)

                    // Opcional: Mostra um alerta rápido avisando o usuário
                    openAlert("Redirecionando", `Item localizado dentro de: ${parent.name}`);
                }
            }

            // Voa até as coordenadas do ALVO no mapa
            // (Nós filhos geralmente não têm lat/lng próprias, usam a do pai)
            if (targetItem.lat !== undefined && targetItem.lng !== undefined) {
                setFlyToCoords({ coords: [targetItem.lat, targetItem.lng], id_solicitacao: Date.now() });
            } else {
                openAlert("Aviso", "Este item não possui localização no mapa.");
            }
        }
    };





    // Função auxiliar para Processar e Criar novas tags no banco
    const processAndSaveTags = async (tagsArray, targetProjectId, targetOwnerId) => {
        if (!tagsArray || tagsArray.length === 0) return [];

        const finalTagIds = [];
        const tagsToCreate = tagsArray.filter(t => t.isNew);
        const existingTags = tagsArray.filter(t => !t.isNew);

        // Submetemos as tags novas ao Firestore no documento settings/tags
        if (tagsToCreate.length > 0 && targetProjectId && targetOwnerId) {
            const updates = {};
            tagsToCreate.forEach(t => {
                const newId = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
                updates[newId] = { id: newId, name: t.name };
                finalTagIds.push(newId);
            });
            const tagRef = doc(db, `artifacts/ftth-production/users/${targetOwnerId}/projects/${targetProjectId}/settings`, 'tags');
            await setDoc(tagRef, updates, { merge: true });
        }

        // Soma os IDs antigos com os novos gerados
        finalTagIds.push(...existingTags.map(t => t.id));
        return finalTagIds;
    };

    // Função para salvar/editar uma única tag diretamente nas configurações do projeto focado
    const handleSaveSingleProjectTag = async (projectId, ownerId, tagId, tagName) => {
        if (isProjectReadOnly(projectId)) return;
        try {
            const tagRef = doc(db, `artifacts/ftth-production/users/${ownerId}/projects/${projectId}/settings`, 'tags');

            // Grava ou atualiza a chave específica no mapa do Firebase settings/tags
            await setDoc(tagRef, {
                [tagId]: { id: tagId, name: tagName.toUpperCase() }
            }, { merge: true });

            console.log(`✅ Tag ${tagName} atualizada com sucesso no projeto ${projectId}`);
        } catch (err) {
            console.error("Erro ao salvar tag do projeto:", err);
            alert("Não foi possível salvar a tag. Verifique suas permissões.");
        }
    };

    // Função para deletar uma tag apagando seu campo no Firestore settings/tags
    const handleDeleteProjectTag = async (projectId, ownerId, tagId, tagName) => {
        if (isProjectReadOnly(projectId)) return;
        if (!window.confirm(`Tem certeza que deseja excluir a tag "${tagName}"? Ela será removida do catálogo do projeto.`)) return;

        try {
            const { deleteField } = await import('firebase/firestore');
            const tagRef = doc(db, `artifacts/ftth-production/users/${ownerId}/projects/${projectId}/settings`, 'tags');

            // Remove o campo do mapa usando o deleteField() nativo do Firestore
            await setDoc(tagRef, {
                [tagId]: deleteField()
            }, { merge: true });

            console.log(`✅ Tag ${tagName} removida com sucesso do projeto ${projectId}`);
        } catch (err) {
            console.error("Erro ao deletar tag do projeto:", err);
            alert("Não foi possível excluir a tag.");
        }
    };

    // --- Impede que o usuario tente criar algum item no mapa sem um projeto ativo. ---
    const activeProjectGuard = () => {
        if (!activeProjectId) {
            openAlert(
                "Atenção",
                <span className="flex items-center gap-1.5 flex-wrap">
                    Para criar ou importar um item, é necessário existir ao menos um projeto e sua função "Editar <PenTool size={14} className="text-blue-600 dark:text-blue-400" />" estar habilitada!
                </span>
            );

            setIsProjectManagerOpen(true); // Abre o modal de projetos para ele escolher
            setInteractionMode('SELECT'); // Reseta a ferramenta atual do cursor
            return false; // Retorna falso para bloquear a continuação do código
        }
        return true; // Retorna verdadeiro se estiver tudo certo
    };



    // --- LÓGICA DE SUBMISSÃO (CRIAÇÃO DE ITENS NO MAPA) ---
    const handleModalSubmit = async (data) => {
        const id = Date.now().toString();

        // --- NOVA LÓGICA: HERANÇA DE PROJETO (FIX E TAGS) ---
        // Se o item que estamos criando tem um Pai (está dentro de algo),
        // ele DEVE pertencer ao mesmo projeto do Pai, ignorando o projeto ativo atual.
        let inheritedProjectId = null;

        if (modalConfig.parentId) {
            // Busca o item Pai na lista de itens carregados
            const parentItem = items.find(i => i.id === modalConfig.parentId);

            // Se achou o pai e ele tem um projeto definido, usamos ele.
            if (parentItem && parentItem._projectId) {
                inheritedProjectId = parentItem._projectId;
            }
        }

        // --- DEFINIÇÃO DO PROJETO ALVO SEGUINDO A NOVA HIERARQUIA ---
        let finalProjectId = activeProjectId; // Regra Primária: Sempre usa o projeto ativo na tela

        if (inheritedProjectId) {
            finalProjectId = inheritedProjectId; // Se tem pai, herda do pai obrigatoriamente
        } else if (modalConfig.mode === 'CABLE') {
            // Se for cabo, herda o projeto do fromNode
            finalProjectId = modalConfig.fromNode && modalConfig.fromNode._projectId;
        }

        // >>> LOGS DE DEPURAÇÃO PARA O CONSOLE <<<
        console.log("=== DEBUG SALVAMENTO DE NOVO ITEM E TAGS ===");
        console.log("1. modalConfig.mode:", modalConfig.mode);
        console.log("2. activeProjectId:", activeProjectId);
        console.log("3. modalConfig.parentId:", modalConfig.parentId);
        console.log("4. inheritedProjectId:", inheritedProjectId);
        console.log("5. modalConfig.fromNode._projectId:", modalConfig.fromNode ? modalConfig.fromNode._projectId : "N/A");
        console.log("6. FINAL PROJECT ID ESCOLHIDO:", finalProjectId);
        console.log("7. Tags recebidas do Modal:", data.tags);

        // Descobre qual projeto é dono (para salvar tags no lugar certo no Firestore)
        const allProjects = [...myProjects, ...sharedProjects];
        const targetProj = allProjects.find(p => p.id === finalProjectId);
        const ownerId = targetProj ? targetProj.ownerId : projectOwnerId;

        console.log("8. Owner ID do Projeto (Target):", ownerId);

        // Processa as tags chamando nossa função nova!
        const processedTagIds = await processAndSaveTags(data.tags, finalProjectId, ownerId);

        console.log("9. IDs Finais de Tags Processadas para o BD:", processedTagIds);
        console.log("============================================");

        const extraMeta = {
            ...(data.specs ? { specs: data.specs } : {}),
            ...(data.notes ? { notes: data.notes } : {}),
        };

        if (modalConfig.mode === 'NODE') {
            saveItem({
                id,
                type: modalConfig.itemType,
                name: data.name,
                lat: modalConfig.lat,
                lng: modalConfig.lng,
                ports: 0,
                color: data.nodeColor,
                parentId: null,
                iconType: data.iconType,
                tags: processedTagIds,
                ...extraMeta,
                // Nó raiz usa o projeto ativo padrão (saveItem lida com isso se não passarmos _projectId)
            });
        }
        else if (modalConfig.mode === 'CABLE') {
            // Cabos não têm lat/lng próprio (dependem dos nós), então segue normal
            saveItem({
                id,
                type: 'CABLE',
                name: data.name,
                ports: parseInt(data.ports),
                color: data.cableColor || '#334155',
                fromNode: modalConfig.fromNode.id,
                toNode: modalConfig.toNode.id,
                tags: processedTagIds,
                _projectId: finalProjectId, // <--- ALINHADO COM A DECISÃO DE PROJETO (ANTES ESTAVA FORÇANDO O fromNode)
                ...extraMeta,
            });
        }
        else if (modalConfig.mode === 'INTERNAL_DEVICE') {
            const persistInternal = modalConfig.onCustomSave || saveItem;
            // Equipamentos internos (OLT/DIO) não precisam de Lat/Lng pois herdam do Pai (POP/Caixa)
            if (modalConfig.itemType === 'OLT') {
                const interfaces = data.manualInterfaces.map((iface, i) => ({ id: Date.now() + i, name: iface.name, portCount: parseInt(iface.portCount) }));
                persistInternal({ id, type: 'OLT', name: data.name, uplinkCount: parseInt(data.uplinks), interfaces, parentId: modalConfig.parentId, _projectId: finalProjectId, ...extraMeta });
            } else if (modalConfig.itemType === 'DIO') {
                const cards = data.manualInterfaces.map((iface, i) => ({ id: Date.now() + i, name: iface.name, portCount: parseInt(iface.portCount) }));
                persistInternal({ id, type: 'DIO', name: data.name, cards, parentId: modalConfig.parentId, ports: 0, _projectId: finalProjectId, ...extraMeta });
            } else {
                persistInternal({ id, type: modalConfig.itemType, name: data.name, ports: parseInt(data.ports), parentId: modalConfig.parentId, _projectId: finalProjectId, ...extraMeta });
            }
        }
        else if (modalConfig.mode === 'SPLITTER') {
            const persistSplitter = modalConfig.onCustomSave || saveItem;
            persistSplitter({ id, type: 'SPLITTER', name: data.name, ports: parseInt(data.ports) + 1, parentId: modalConfig.parentId, _projectId: finalProjectId, ...extraMeta });
        }

        setModalConfig(null);
        cableStartNodeRef.current = null; // Zera a ref junto com o state
        setCableStartNode(null);
        setPendingConn(null);
        setInteractionMode('SELECT');
    };

    const handleSaveArea = async (data) => {
        const { name, color, colorOpacity, fillColor, fillOpacity, tags, specs, notes } = data;
        const finalPositions = areaModalConfig.positions;

        const existingArea = items.find(i => i.id === areaModalConfig.id) || {};
        const targetProjectId = existingArea._projectId || activeProjectId;

        // Descobre qual projeto é dono (para salvar tags no lugar certo no Firestore)
        const allProjects = [...myProjects, ...sharedProjects];
        const targetProj = allProjects.find(p => p.id === targetProjectId);
        const ownerId = targetProj ? targetProj.ownerId : projectOwnerId;

        const processedTagIds = await processAndSaveTags(tags, targetProjectId, ownerId);

        saveItem({
            ...existingArea,
            id: areaModalConfig.id || uuidv4(),
            type: 'AREA',
            name: name || 'Nova Área',
            color: color || '#3b82f6',
            colorOpacity: colorOpacity,
            fillColor: fillColor || '#3b82f6',
            fillOpacity: fillOpacity,
            positions: finalPositions,
            tags: processedTagIds,
            specs: specs || null,
            ...(!areaModalConfig.id && notes ? { notes } : {}),
            _projectId: targetProjectId
        });

        setAreaModalConfig(null);
        setPreviewAreaConfig(null);
    };

    // 1. Clique no Fundo do Mapa (Adicionar Nó)
    const handleMapBgClick = (latlng) => {
        if (!latlng) {
            // Mantém drawers laterais (Cabo, POP, CTO, CEO, Torre, Poste, Objeto, Área) persistentes ao clicar no mapa (fecham apenas pelo botão X)
            return;
        }
        if (interactionMode === 'ADD_NODE' && nodeTypeToAdd) {
            if (!activeProjectGuard()) return; //Impede o usuario de criar um nó sem que um projeto esteja selecionado

            setModalConfig({
                mode: 'NODE',
                itemType: nodeTypeToAdd,
                lat: latlng.lat,
                lng: latlng.lng,
                defaultName: `${ITEM_TYPES[nodeTypeToAdd].label} ${items.filter(i => i.type === nodeTypeToAdd).length + 1}`
            });
        }
        else if (interactionMode === 'ADD_CLIENT') {
            if (!activeProjectGuard()) return; //Impede o usuario de criar um nó sem que um projeto esteja selecionado

            // MUDANÇA: Guarda na memória dedicada
            setNewClientPosition({ lat: latlng.lat, lng: latlng.lng });
            setClientWizard({ step: 'NAME', data: {} });
            setInteractionMode('SELECT');
        }
    };

    // 2. Clique em um Nó no Mapa (Conectar Cabo ou Selecionar)
    const handleMapNodeClick = (node) => {
        if (interactionMode === 'DRAW_CABLE') {

            // LÊ o valor ATUAL via ref (sem stale closure)
            const currentStart = cableStartNodeRef.current;
            console.log('[App] handleMapNodeClick chamado | nó:', node.name, '| cableStartNode:', currentStart?.name || 'null');
            if (!currentStart) {
                console.log('[App] -> Definindo 1º nó:', node.name);
                cableStartNodeRef.current = node;  // Atualiza ref IMEDIATAMENTE
                setCableStartNode(node);            // Atualiza state para UI
            } else if (currentStart.id !== node.id) {
                console.log('[App] -> Criando cabo entre:', currentStart.name, 'e', node.name);
                setModalConfig({
                    mode: 'CABLE',
                    fromNode: currentStart,
                    toNode: node,
                    defaultName: `Cabo ${items.filter(i => i.type === 'CABLE').length + 1}`,
                    defaultPorts: 12
                });
            }
        }
        else {         // Seleção Normal
            requestDetailTransition(node.id);
        }
    };

    // Função auxiliar para garantir que só acessamos o banco se tiver usuário (retorna Promise para await em lote)
    const dbAction = (fn) => (user && db ? fn() : undefined);

    const saveItem = (item) => dbAction(async () => {
        let finalProjectId = null;

        // 0. GUARD: Verifica permissão de escrita
        const existingCheck = items.find(i => i.id === item.id);
        const checkProjId = existingCheck?._projectId || item._projectId || activeProjectId;
        if (checkProjId && isProjectReadOnly(checkProjId)) {
            openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível salvar alterações.");
            return;
        }

        // 1. VERIFICAÇÃO INTELIGENTE DE PROJETO
        const existingItem = items.find(i => i.id === item.id);

        if (existingItem) {
            // CASO 1: EDIÇÃO -> Mantém o projeto original do item (não importa qual está ativo)
            finalProjectId = existingItem._projectId;
        } else if (item._projectId) {
            // CASO 2: PROJETO FORÇADO -> Ex: Caixa criada ao seccionar um cabo
            finalProjectId = item._projectId;
        } else if (item.parentId) {
            // CASO 3: NOVO ITEM DENTRO DE OUTRO (Ex: Placa na OLT) -> Herda do Pai
            const parent = items.find(i => i.id === item.parentId);
            if (parent) {
                finalProjectId = parent._projectId;
            }
        } else if (item.type === 'CABLE' && item.fromNode) {
            // CASO 4: NOVO CABO -> Herda do Nó de origem (fromNode)
            const fromNodeItem = items.find(i => i.id === item.fromNode);
            if (fromNodeItem) {
                finalProjectId = fromNodeItem._projectId;
            }
        }

        // Fallback: Se não caiu nos casos acima, tenta usar o projeto ativo (ex: criar poste novo no mapa)
        if (!finalProjectId) finalProjectId = activeProjectId;

        // Se mesmo assim não tiver projeto, bloqueia
        if (!finalProjectId) {
            openAlert("Atenção", "Selecione um projeto ativo para criar novos itens na raiz.");
            setIsProjectManagerOpen(true);
            return;
        }

        // 2. DESCOBRIR O DONO DO PROJETO ALVO
        const allProjects = [...myProjects, ...sharedProjects];
        const targetProjectData = allProjects.find(p => p.id === finalProjectId);
        // Se não achar (raro), usa o dono atual como segurança
        const targetOwnerId = targetProjectData ? targetProjectData.ownerId : projectOwnerId;

        // 3. PREPARAR DADOS
        const payload = JSON.parse(JSON.stringify(item));
        delete payload._projectId; // Não salvamos isso no documento, pois é inferido pela pasta

        // --- AUDIT TRAIL (salva apenas uid) ---
        const now = new Date().toISOString();

        if (existingItem) {
            // EDIÇÃO: Preserva dados de criação originais, atualiza modificação
            payload.createdAt = existingItem.createdAt || payload.createdAt || now;
            payload.createdBy = existingItem.createdBy || payload.createdBy || user.uid;
            payload.modifiedAt = now;
            payload.modifiedBy = user.uid;
        } else {
            // CRIAÇÃO: Salva dados de criação
            payload.createdAt = now;
            payload.createdBy = user.uid;
        }

        // Mantém campos legados por retrocompatibilidade
        payload.updatedAt = now;
        payload.lastEditor = user.uid;

        // 4. SALVAR NO CAMINHO CERTO
        const itemRef = doc(db, `artifacts/ftth-production/users/${targetOwnerId}/projects/${finalProjectId}/items`, item.id);
        await setDoc(itemRef, payload);
    });

    const saveConnection = (conn) => dbAction(async () => {
        // 1. Busca o item de origem para descobrir o projeto dele
        const sourceItem = items.find(i => i.id === conn.fromId);

        // Se achou a origem, usa o projeto dela. Se não, tenta o ativo.
        const targetProjectId = (sourceItem && sourceItem._projectId) ? sourceItem._projectId : activeProjectId;

        // GUARD: Verifica permissão de escrita
        if (targetProjectId && isProjectReadOnly(targetProjectId)) {
            openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível criar conexões.");
            return;
        }

        if (!targetProjectId) {
            console.error("Erro: Não foi possível identificar o projeto para esta conexão.");
            return;
        }

        // 2. Descobre o dono do projeto
        const allProjects = [...myProjects, ...sharedProjects];
        const targetProjectData = allProjects.find(p => p.id === targetProjectId);
        const targetOwnerId = targetProjectData ? targetProjectData.ownerId : projectOwnerId;

        // 3. AUDIT TRAIL para conexões (salva apenas uid)
        const nowConn = new Date().toISOString();

        // Verifica se a conexão já existe (edição vs criação)
        const existingConn = connections.find(c => c.id === conn.id);
        const connPayload = { ...conn };

        if (existingConn) {
            connPayload.createdAt = existingConn.createdAt || nowConn;
            connPayload.createdBy = existingConn.createdBy || user.uid;
            connPayload.modifiedAt = nowConn;
            connPayload.modifiedBy = user.uid;
        } else {
            connPayload.createdAt = nowConn;
            connPayload.createdBy = user.uid;
        }

        // 4. Salva
        await setDoc(doc(db, `artifacts/ftth-production/users/${targetOwnerId}/projects/${targetProjectId}/connections`, conn.id), connPayload);
    });


    const deleteItemDB = (id) => {
        // GUARD: Verifica permissão de escrita
        const itemToDelete = items.find(i => i.id === id);
        const projId = itemToDelete?._projectId || activeProjectId;
        if (projId && isProjectReadOnly(projId)) {
            openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível excluir itens.");
            return;
        }
        batchDelete([id]);
    };

    const cleanUpClientSignal = async (conn, targetOwnerId = null, targetProjectId = null) => {
        // Verifica se a conexão existe
        if (!conn) return;

        const targetItem = items.find(i => i.id === conn.toId);
        const sourceItem = items.find(i => i.id === conn.fromId);

        // Descobre quem é o Splitter e quem é o Cliente na relação
        let splitterId = null;
        let portId = null;

        // Caso 1: Splitter -> Cliente (Padrão)
        if (sourceItem?.type === 'SPLITTER' && targetItem?.type === 'CLIENT') {
            splitterId = sourceItem.id;
            portId = conn.fromPort;
        }
        // Caso 2: Cliente -> Splitter (Raro, mas possível se desenhar ao contrário)
        else if (targetItem?.type === 'SPLITTER' && sourceItem?.type === 'CLIENT') {
            splitterId = targetItem.id;
            portId = conn.toPort;
        }

        // Se achou um par Splitter-Cliente, limpa o sinal no projeto ao qual o splitter pertence
        if (splitterId && portId !== null) {
            const resolved = resolveProjectOwnerForItem(splitterId);
            const finalProjectId = targetProjectId || resolved.targetProjectId || conn._projectId;
            let finalOwnerId = targetOwnerId || resolved.targetOwner;

            if (!finalOwnerId && finalProjectId) {
                const allProjects = [...myProjects, ...sharedProjects];
                const targetProj = allProjects.find(p => p.id === finalProjectId);
                finalOwnerId = targetProj?.ownerId || (myProjects.some(p => p.id === finalProjectId) ? user?.uid : null);
            }

            if (!finalProjectId || !finalOwnerId) {
                console.warn("Aviso: Tentativa de limpar sinal sem projeto ou dono definidos.");
                return;
            }

            const signalKey = `${splitterId}-${portId}`;
            const currentConfig = signalNames[signalKey];

            if (currentConfig && currentConfig.local) {
                // Remove apenas os sinais que começam com 'client-'
                const newLocal = currentConfig.local.filter(s => !s.id.startsWith('client-'));
                const isEmpty = newLocal.length === 0 && (currentConfig.allowed === null || currentConfig.allowed === undefined);
                const payload = isEmpty ? deleteField() : { ...currentConfig, local: newLocal };

                await setDoc(
                    doc(db, `artifacts/ftth-production/users/${finalOwnerId}/projects/${finalProjectId}/settings`, 'signals'),
                    { [signalKey]: payload },
                    { merge: true }
                );
            }
        }
    };

    const deleteConnectionDB = (id) => dbAction(async () => {
        // 1. Busca a conexão na lista atual para pegar os dados e o _projectId
        const conn = connections.find(c => c.id === id);

        if (conn) {
            // Define o projeto alvo: Prioridade para a conexão, ou o item de origem, senão o ativo
            let targetProjectId = conn._projectId;
            if (!targetProjectId) {
                const sourceItem = items.find(i => i.id === conn.fromId);
                targetProjectId = (sourceItem && sourceItem._projectId) ? sourceItem._projectId : activeProjectId;
            }

            // GUARD: Verifica permissão de escrita
            if (targetProjectId && isProjectReadOnly(targetProjectId)) {
                openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível excluir conexões.");
                return;
            }

            if (!targetProjectId) {
                console.error("Erro Crítico: Tentativa de deletar conexão sem projeto definido.");
                return;
            }

            // 2. Descobre quem é o DONO deste projeto
            const allProjects = [...myProjects, ...sharedProjects];
            const targetProjectData = allProjects.find(p => p.id === targetProjectId);
            const targetOwnerId = targetProjectData ? targetProjectData.ownerId : projectOwnerId;

            // 3. Tenta limpar o sinal do cliente (passando donos corrigidos)
            await cleanUpClientSignal(conn, targetOwnerId, targetProjectId);

            // 4. Apaga a conexão no caminho NOVO (dentro de projects/{id})
            await deleteDoc(doc(db, `artifacts/ftth-production/users/${targetOwnerId}/projects/${targetProjectId}/connections`, id));
        }
    });

    const handleCreateProject = async (name) => {
        // Gera um ID único
        const newId = `proj_${Date.now()}`;

        // CORREÇÃO: Usa user.uid (Eu) em vez de projectOwnerId (O dono do projeto atual)
        // Isso garante que o projeto seja criado na MINHA conta, mesmo se eu estiver visitando outra.
        await setDoc(doc(db, `artifacts/ftth-production/users/${user.uid}/projects`, newId), {
            name,
            createdAt: new Date().toISOString()
        });

        // Ao criar, mudamos o foco para este novo projeto
        setActiveProjectId(newId);
        setProjectOwnerId(user.uid); // <--- IMPORTANTE: Força o "Dono Atual" ser eu mesmo
        setVisibleProjectIds(prev => [...new Set([...prev, newId])]);
    };

    // --- FUNÇÕES DE DELEÇÃO E RENOMEAR ---
    const performDeleteProject = async (id, onProgress) => {
        const uid = user.uid;
        const projectPath = `artifacts/ftth-production/users/${uid}/projects/${id}`;

        const subCollections = [
            { name: 'items', label: 'itens e fotos', startPct: 5, endPct: 55 },
            { name: 'connections', label: 'conexões', startPct: 55, endPct: 78 },
            { name: 'settings', label: 'configurações', startPct: 78, endPct: 90 },
        ];

        const deleteCollection = async ({ name: colName, label, startPct, endPct }) => {
            onProgress?.(`Carregando ${label}...`, startPct);
            const colRef = collection(db, `${projectPath}/${colName}`);
            const snapshot = await getDocs(colRef);

            if (snapshot.empty) {
                onProgress?.(`Removendo ${label}...`, endPct);
                return;
            }

            const docs = snapshot.docs;
            const CHUNK_SIZE = 400;

            for (let i = 0; i < docs.length; i += CHUNK_SIZE) {
                const batch = writeBatch(db);
                const chunk = docs.slice(i, i + CHUNK_SIZE);
                const doneCount = Math.min(i + chunk.length, docs.length);
                const pct = Math.round(startPct + (doneCount / docs.length) * (endPct - startPct));
                onProgress?.(`Removendo ${label} (${doneCount}/${docs.length})...`, pct);

                // --- NOVO: Deletar imagens do Storage se for a coleção de itens ---
                if (colName === 'items') {
                    const imagePromises = [];
                    chunk.forEach(docSnap => {
                        const data = docSnap.data();
                        if (data.photos && data.photos.length > 0) {
                            data.photos.forEach(photo => {
                                // Apaga a imagem ORIGINAL
                                if (photo.path) {
                                    const imageRef = ref(storage, photo.path);
                                    imagePromises.push(
                                        deleteObject(imageRef).catch(err => {
                                            console.warn(`Aviso: Não foi possível apagar a imagem ${photo.path}`, err.code);
                                        })
                                    );
                                }
                                // [CORREÇÃO] Apaga a MINIATURA também (gerada a partir da atualização do sistema)
                                if (photo.thumbnailPath) {
                                    const thumbRef = ref(storage, photo.thumbnailPath);
                                    imagePromises.push(
                                        deleteObject(thumbRef).catch(err => {
                                            console.warn(`Aviso: Não foi possível apagar miniatura ${photo.thumbnailPath}`, err.code);
                                        })
                                    );
                                }
                            });
                        }
                    });
                    if (imagePromises.length > 0) {
                        await Promise.all(imagePromises);
                    }
                }
                // -------------------------------------------------------------------

                chunk.forEach(doc => batch.delete(doc.ref));

                await batch.commit();
            }
        };

        for (const col of subCollections) {
            await deleteCollection(col);
        }

        onProgress?.('Removendo convites e registro do projeto...', 95);
        const finalBatch = writeBatch(db);
        const projectRef = doc(db, `artifacts/ftth-production/users/${uid}/projects`, id);
        finalBatch.delete(projectRef);

        const invitesQuery = query(collection(db, 'ftth_invitations'), where('projectId', '==', id));
        const invitesSnap = await getDocs(invitesQuery);
        invitesSnap.forEach(inv => {
            finalBatch.delete(inv.ref);
        });

        await finalBatch.commit();
        onProgress?.('Exclusão concluída!', 100);

        if (activeProjectId === id) {
            setActiveProjectId(null);
            setProjectOwnerId(uid);
        }

        setVisibleProjectIds(prev => prev.filter(p => p !== id));
    };

    // const handleDeleteProject = (id) => {
    //     // 1. Buscamos o nome real do projeto para exibir na trava de segurança
    //     // Ele varre seus projetos pessoais e compartilhados e extrai o nome
    //     const projectToDelete = [...myProjects, ...sharedProjects].find(p => p.id === id);
    //     const projectName = projectToDelete ? projectToDelete.name : "PROJETO";

    //     // 2. Setamos o estado do modal diretamente, ignorando o openConfirm, 
    //     // para injetarmos o 'requireTextMatch' perfeitamente.
    //     setConfirmConfig({
    //         title: "Excluir Projeto",
    //         message: `ATENÇÃO: Esta ação é irreversível.\n\nIsso apagará permanentemente todos os dados do projeto "${projectName}".\n`,
    //         requireTextMatch: projectName, // <-- A MÁGICA DE SEGURANÇA AQUI
    //         onClose: () => setConfirmConfig(null), // Repassamos a função para o botão cancelar funcionar
    //         onConfirm: async () => {
    //             setIsLoading(true);
    //             try {
    //                 await performDeleteProject(id);
    //                 openAlert("Sucesso", "Projeto excluído.");
    //             } catch (error) {
    //                 console.error("Erro ao deletar projeto:", error);
    //                 if (error.code === 'permission-denied' || (error.message && error.message.includes('Missing or insufficient permissions'))) {
    //                     openAlert("Acesso Negado", "Você não tem permissões para excluir este projeto ou ele contém dados protegidos.");
    //                 } else {
    //                     openAlert("Erro", "Falha ao excluir projeto.");
    //                 }
    //             } finally {
    //                 setIsLoading(false);
    //             }
    //         }
    //     });
    // };

    const handleDeleteProject = (id) => {
        // Busca o nome real do projeto para a trava de segurança
        const projectToDelete = [...myProjects, ...sharedProjects].find(p => p.id === id);
        const projectName = projectToDelete ? projectToDelete.name : "PROJETO";

        setConfirmConfig({
            title: "Excluir Projeto",
            message: `\nATENÇÃO: Esta ação é irreversível.\nIsso apagará permanentemente todos os dados do projeto "${projectName}".\n\nDeseja realmente continuar?`,
            requireTextMatch: projectName, // <-- Trava de segurança ativada com o nome do projeto
            onClose: () => setConfirmConfig(null),
            onConfirm: async () => {
                setConfirmConfig(null);
                setIsLoading(true);
                setIsProcessing(true);
                setProcessingProgress(5);
                setProcessingMessage(`Excluindo projeto "${projectName}"...`);
                try {
                    await performDeleteProject(id, (msg, pct) => {
                        setProcessingMessage(`${projectName}: ${msg}`);
                        setProcessingProgress(pct);
                    });
                    openAlert("Sucesso", "Projeto excluído.");
                } catch (error) {
                    console.error("Erro ao deletar projeto:", error);
                    if (error.code === 'permission-denied' || (error.message && error.message.includes('Missing or insufficient permissions'))) {
                        openAlert("Acesso Negado", "Você não tem permissões para excluir este projeto ou ele contém dados protegidos.");
                    } else {
                        openAlert("Erro", "Falha ao excluir projeto.");
                    }
                } finally {
                    setIsProcessing(false);
                    setProcessingMessage('');
                    setProcessingProgress(null);
                    setIsLoading(false);
                }
            }
        });
    };

    const handleBulkDeleteProject = async (ids) => {
        if (ids.length === 0) return;

        setConfirmConfig({
            title: "Excluir Projetos",
            message: `\nATENÇÃO: Esta ação é irreversível.\nIsso apagará permanentemente os ${ids.length} projetos selecionados e seus dados.\n\nDeseja realmente continuar?`,
            requireTextMatch: "Excluir projetos", // <-- Trava de segurança coletiva ativada
            onClose: () => setConfirmConfig(null),
            onConfirm: async () => {
                setConfirmConfig(null);
                setIsLoading(true);
                setIsProcessing(true);
                setProcessingProgress(2);
                setProcessingMessage(`Excluindo ${ids.length} projeto(s)...`);
                try {
                    const total = ids.length;
                    for (let idx = 0; idx < total; idx++) {
                        const id = ids[idx];
                        const proj = [...myProjects, ...sharedProjects].find(p => p.id === id);
                        const label = proj?.name || `Projeto ${idx + 1}`;
                        await performDeleteProject(id, (msg, innerPct) => {
                            const overallPct = Math.round(((idx + innerPct / 100) / total) * 100);
                            setProcessingProgress(Math.max(2, Math.min(100, overallPct)));
                            setProcessingMessage(`(${idx + 1}/${total}) ${label}: ${msg}`);
                        });
                    }
                    openAlert("Sucesso", `${ids.length} projetos excluídos.`);
                } catch (error) {
                    console.error(error);
                    openAlert("Erro", "Falha ao excluir alguns projetos em massa.");
                } finally {
                    setIsProcessing(false);
                    setProcessingMessage('');
                    setProcessingProgress(null);
                    setIsLoading(false);
                }
            }
        });
    };

    const handleRenameProject = async (id, newName) => {
        if (!newName.trim()) return;

        try {
            const batch = writeBatch(db);

            // 1. Atualiza o Projeto em Si
            const projectRef = doc(db, `artifacts/ftth-production/users/${user.uid}/projects`, id);
            batch.update(projectRef, { name: newName });

            // 2. Atualiza os Convites Atrelados (Para os convidados verem o nome novo)
            const invitesQuery = query(collection(db, 'ftth_invitations'), where('projectId', '==', id));
            const invitesSnap = await getDocs(invitesQuery);

            invitesSnap.forEach(inv => {
                batch.update(inv.ref, { projectName: newName });
            });

            await batch.commit();

        } catch (error) {
            console.error("Erro ao renomear projeto:", error);
            openAlert("Erro", "Não foi possível renomear o projeto.");
        }
    };

    const handleToggleProjectVisibility = (id) => {
        // 1. LÓGICA NOVA: Segurança da Caneta
        // Verificamos: O projeto clicado é o Ativo? E ele está visível atualmente?
        // Se sim, significa que vamos ocultá-lo, logo devemos desligar a caneta.
        if (activeProjectId === id && visibleProjectIds.includes(id)) {
            setActiveProjectId(null);
        }

        // 2. Lógica Original: Alternar Visibilidade
        setVisibleProjectIds(prev => {
            if (prev.includes(id)) {
                return prev.filter(p => p !== id); // Remove da lista (Oculta)
            } else {
                return [...prev, id]; // Adiciona na lista (Mostra)
            }
        });
    };

    // --- HELPER: Verificar se um projeto é somente leitura (Visualizador Restrito) ---
    const isProjectReadOnly = (projectId) => {
        const shared = sharedProjects.find(p => p.id === projectId);
        return shared?.permission === 'READ_ONLY_GEOMETRY';
    };

    // Função: Enviar Convite (com nível de permissão)
    const handleShareProject = async (projectId, email, permission = 'FULL_ACCESS') => {
        const project = myProjects.find(p => p.id === projectId);
        if (!project) return;

        try {
            await addDoc(collection(db, 'ftth_invitations'), {
                fromUid: user.uid,
                fromEmail: user.email,
                toEmail: email.trim(),
                projectId: project.id,
                projectName: project.name,
                permission,
                status: 'pending',
                createdAt: new Date().toISOString()
            });
            openAlert("Sucesso", `Convite enviado para ${email}!`);
        } catch (error) {
            console.error(error);
            openAlert("Erro", "Não foi possível enviar o convite.");
        }
    };

    // --- FUNÇÕES DE OPERAÇÃO EM MASSA (BULK) ---
    // ------------- pode substituir a handleShareProject antiga ou adicionar estas novas ---------
    // 1. Compartilhar Vários Projetos com Vários Emails
    const handleBulkShare = async (projectIds, emails, permission = 'FULL_ACCESS') => {
        if (projectIds.length === 0 || emails.length === 0) return;

        setIsLoading(true);
        try {
            const allOperations = [];
            const timestamp = new Date().toISOString();

            // Cria uma operação para cada combinação de Projeto x Email
            projectIds.forEach(pid => {
                const project = myProjects.find(p => p.id === pid);
                if (!project) return;

                emails.forEach(email => {
                    allOperations.push({
                        fromUid: user.uid,
                        fromEmail: user.email,
                        toEmail: email.trim(),
                        projectId: project.id,
                        projectName: project.name,
                        permission,
                        status: 'pending',
                        createdAt: timestamp
                    });
                });
            });

            // Executa em Lotes de 450 (Limite do Firebase é 500)
            const CHUNK_SIZE = 450;
            for (let i = 0; i < allOperations.length; i += CHUNK_SIZE) {
                const chunk = allOperations.slice(i, i + CHUNK_SIZE);
                const batch = writeBatch(db);

                chunk.forEach(data => {
                    const newRef = doc(collection(db, 'ftth_invitations')); // Gera ID auto
                    batch.set(newRef, data);
                });

                await batch.commit();
            }

            const permLabel = permission === 'READ_ONLY_GEOMETRY' ? '(Técnico de Ativação)' : '(Projetista)';
            openAlert("Sucesso", `${allOperations.length} convites ${permLabel} enviados com sucesso!`);

        } catch (error) {
            console.error("Erro no envio em massa:", error);
            openAlert("Erro", "Falha ao enviar convites em massa.");
        } finally {
            setIsLoading(false);
        }
    };

    // Função: Aceitar/Recusar Convite
    const handleRespondInvite = async (invite, response) => {
        try {
            if (response === 'rejected') {
                // Se recusar, apaga o convite
                await deleteDoc(doc(db, 'ftth_invitations', invite.id));
            } else {
                // Se aceitar, atualiza status
                await updateDoc(doc(db, 'ftth_invitations', invite.id), {
                    status: 'accepted',
                    acceptedAt: new Date().toISOString()
                });
            }
        } catch (error) {
            console.error(error);
            openAlert("Erro", "Falha ao processar convite.");
        }
    };

    // Função para trocar o projeto ATIVO (A Caneta) - Com Toggle
    const handleSetActiveProject = (project) => {
        // Verifica se o projeto clicado JÁ É o ativo
        if (activeProjectId === project.id) {
            // --- DESATIVAR (Toggle OFF) ---
            setActiveProjectId(null);

            // Volta o "dono" para o seu próprio usuário por segurança
            // Isso evita tentar salvar coisas no banco de outra pessoa sem projeto definido
            setProjectOwnerId(user.uid);
        } else {
            // GUARD: Bloqueia ativação da caneta em projetos somente visualização
            if (isProjectReadOnly(project.id)) {
                openAlert("Acesso Restrito", "Este projeto foi compartilhado somente para visualização. Não é possível ativar o modo de edição.");
                return;
            }

            // --- ATIVAR (Toggle ON) - Lógica Original ---

            // 1. Define o ID ativo
            setActiveProjectId(project.id);

            // 2. Define quem é o DONO dos dados
            setProjectOwnerId(project.ownerId);

            // 3. Garante que ele fique visível (Olho aberto)
            setVisibleProjectIds(prev => [...new Set([...prev, project.id])]);
        }
    };

    const handleRevokeShare = async (inviteId) => {
        openConfirm(
            "Revogar Acesso",
            "Deseja revogar o acesso a este projeto?",
            async () => {
                try {
                    await deleteDoc(doc(db, 'ftth_invitations', inviteId));
                    openAlert("Sucesso", "Acesso revogado.");
                } catch (error) {
                    console.error(error);
                    openAlert("Erro", "Falha ao revogar acesso.");
                }
            }
        );
    };

    const handleBulkRevokeShare = async (inviteIds) => {
        if (inviteIds.length === 0) return;

        openConfirm(
            "Sair dos Projetos",
            `\nDeseja realmente sair de ${inviteIds.length} projetos simultaneamente? Você perderá permanentemente o acesso a eles.\n\nContinuar?`,
            async () => {
                setIsLoading(true);
                try {
                    const batch = writeBatch(db);
                    // O "Confirmar" em lote num projeto compartilhado significa apenas apagar o próprio convite
                    inviteIds.forEach(id => {
                        batch.delete(doc(db, 'ftth_invitations', id));
                    });
                    await batch.commit();
                    openAlert("Sucesso", `Você saiu de ${inviteIds.length} projetos.`);
                } catch (error) {
                    console.error("Erro ao sair em massa:", error);
                    openAlert("Erro", "Falha ao sair dos projetos compartilhados.");
                } finally {
                    setIsLoading(false);
                }
            }
        );
    };

    // Função: Alternar Permissão de um Compartilhamento (Toggle Rápido)
    const handleUpdateSharePermission = async (inviteId, newPermission) => {
        try {
            await updateDoc(doc(db, 'ftth_invitations', inviteId), {
                permission: newPermission
            });
        } catch (error) {
            console.error("Erro ao atualizar permissão:", error);
            openAlert("Erro", "Não foi possível alterar a permissão.");
        }
    };

    // 2. Transferir Vários Projetos Simultaneamente (Geralmente para 1 pessoa)
    const handleBulkTransfer = async (projectIds, email) => {
        if (projectIds.length === 0 || !email) return;

        openConfirm(
            "Transferir Projetos",
            `ATENÇÃO: Você vai transferir ${projectIds.length} projetos para ${email}.\n\nVocê perderá o acesso a todos eles se o destinatário aceitar.\n\nContinuar?`,
            async () => {
                setIsLoading(true);
                try {
                    const batch = writeBatch(db);
                    projectIds.forEach(pid => {
                        const project = myProjects.find(p => p.id === pid);
                        if (project) {
                            const newRef = doc(collection(db, 'ftth_transfers'));
                            batch.set(newRef, {
                                fromUid: user.uid,
                                fromEmail: user.email,
                                toEmail: email.trim(),
                                projectId: project.id,
                                projectName: project.name,
                                status: 'pending',
                                createdAt: new Date().toISOString()
                            });
                        }
                    });
                    await batch.commit();
                    openAlert("Sucesso", "Solicitações de transferência enviadas!");
                } catch (error) {
                    console.error(error);
                    openAlert("Erro", "Falha na transferência em massa.");
                } finally {
                    setIsLoading(false);
                }
            }
        );
    };

    // const handleBulkDeleteProject = async (ids) => {
    //     if (ids.length === 0) return;
    //     openConfirm(
    //         "Excluir Projetos",
    //         `ATENÇÃO: Esta ação é IRREVERSÍVEL.\n\nIsso apagará PERMANENTEMENTE os ${ids.length} projetos selecionados e seus dados.\n\nDeseja realmente continuar?`,
    //         async () => {
    //             setIsLoading(true);
    //             try {
    //                 for (const id of ids) {
    //                     await performDeleteProject(id);
    //                 }
    //                 openAlert("Sucesso", `${ids.length} projetos excluídos.`);
    //             } catch (error) {
    //                 console.error(error);
    //                 openAlert("Erro", "Falha ao excluir alguns projetos em massa.");
    //             } finally {
    //                 setIsLoading(false);
    //             }
    //         }
    //     );
    // };

    const handleBulkToggleProjectVisibility = (ids) => {
        setVisibleProjectIds(prev => {
            const anyVisible = ids.some(id => prev.includes(id));
            if (anyVisible) {
                // Se algum estiver visível, vamos ocultar todos os selecionados
                return prev.filter(p => !ids.includes(p));
            } else {
                // Se nenhum estiver visível, vamos mostrar todos os selecionados
                return [...new Set([...prev, ...ids])];
            }
        });
    };


    // Resolve o projeto e o dono reais a partir de um itemId ou chave composta ("<itemId>-<portIndex>..."),
    // caminhando pela cadeia de parentId (ex: splitter -> caixa -> Projeto A) sem depender de activeProjectId.
    const resolveProjectOwnerForItem = (explicitItemId = null, compositeKey = null) => {
        let item = explicitItemId ? items.find(i => i.id === explicitItemId) : null;

        // Match seguro para UUIDs com hífens: seleciona o item cujo id é prefixo exato mais longo da chave
        if (!item && compositeKey) {
            let bestMatch = null;
            for (const candidate of items) {
                if (!candidate?.id) continue;
                if (compositeKey === candidate.id || compositeKey.startsWith(`${candidate.id}-`)) {
                    if (!bestMatch || candidate.id.length > bestMatch.id.length) {
                        bestMatch = candidate;
                    }
                }
            }
            item = bestMatch;
        }

        let targetProjectId = null;
        const visited = new Set();
        let current = item;
        while (current && !visited.has(current.id)) {
            visited.add(current.id);
            if (current._projectId) {
                targetProjectId = current._projectId;
                break;
            }
            current = current.parentId ? items.find(i => i.id === current.parentId) : null;
        }

        if (!targetProjectId) {
            targetProjectId = activeProjectId || null;
        }
        if (!targetProjectId) {
            return { item, targetProjectId: null, targetOwner: null };
        }

        const allProjects = [...myProjects, ...sharedProjects];
        const targetProj = allProjects.find(p => p.id === targetProjectId);
        const targetOwner = targetProj?.ownerId || (myProjects.some(p => p.id === targetProjectId) ? user?.uid : null);

        return { item, targetProjectId, targetOwner };
    };

    const updateLabelDB = (v, explicitItemId = null) => dbAction(async () => {
        if (!v || typeof v !== 'object') return;
        const entries = Object.entries(v);
        if (entries.length === 0) return;

        const grouped = new Map();
        for (const [key, val] of entries) {
            const { targetProjectId, targetOwner } = resolveProjectOwnerForItem(
                entries.length === 1 ? explicitItemId : null,
                key
            );
            if (!targetProjectId || !targetOwner) {
                console.warn('updateLabelDB: Não foi possível identificar o projeto da porta:', key);
                continue;
            }
            if (isProjectReadOnly(targetProjectId)) {
                openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível renomear portas.");
                return;
            }

            const bucketKey = `${targetOwner}::${targetProjectId}`;
            if (!grouped.has(bucketKey)) {
                grouped.set(bucketKey, { targetOwner, targetProjectId, data: {} });
            }
            const cleanVal = (typeof val === 'string' && val.trim() === '') ? deleteField() : val;
            grouped.get(bucketKey).data[key] = cleanVal;
        }

        for (const { targetOwner, targetProjectId, data } of grouped.values()) {
            await setDoc(
                doc(db, `artifacts/ftth-production/users/${targetOwner}/projects/${targetProjectId}/settings`, 'portLabels'),
                data,
                { merge: true }
            );
        }
        // Atualização otimista local para evitar flash/reset antes do onSnapshot retornar em produção
        setPortLabels((prev) => {
            const next = { ...prev };
            for (const [k, val] of entries) {
                if (typeof val === 'string' && val.trim() === '') delete next[k];
                else next[k] = val;
            }
            return next;
        });
    });

    const updateSignalDB = (v, explicitItemId = null) => dbAction(async () => {
        if (!v || typeof v !== 'object') return;
        const entries = Object.entries(v);
        if (entries.length === 0) return;

        const grouped = new Map();
        for (const [key, val] of entries) {
            const { targetProjectId, targetOwner } = resolveProjectOwnerForItem(
                entries.length === 1 ? explicitItemId : null,
                key
            );
            if (!targetProjectId || !targetOwner) {
                console.warn('updateSignalDB: Não foi possível identificar o projeto do sinal:', key);
                continue;
            }
            if (isProjectReadOnly(targetProjectId)) {
                openAlert("Acesso Restrito", "Você tem permissão somente de visualização neste projeto. Não é possível gerenciar sinais.");
                return;
            }

            const bucketKey = `${targetOwner}::${targetProjectId}`;
            if (!grouped.has(bucketKey)) {
                grouped.set(bucketKey, { targetOwner, targetProjectId, data: {} });
            }

            const isEmptySignalConfig = !val || (
                typeof val === 'object' &&
                !Array.isArray(val) &&
                (!val.local || val.local.length === 0) &&
                (val.allowed === null || val.allowed === undefined)
            );
            grouped.get(bucketKey).data[key] = isEmptySignalConfig ? deleteField() : val;
        }

        for (const { targetOwner, targetProjectId, data } of grouped.values()) {
            await setDoc(
                doc(db, `artifacts/ftth-production/users/${targetOwner}/projects/${targetProjectId}/settings`, 'signals'),
                data,
                { merge: true }
            );
        }
        // Atualização otimista local para evitar flash/reset antes do onSnapshot retornar em produção
        setSignalNames((prev) => {
            const next = { ...prev };
            for (const [k, val] of entries) {
                const isEmpty = !val || (
                    typeof val === 'object' &&
                    !Array.isArray(val) &&
                    (!val.local || val.local.length === 0) &&
                    (val.allowed === null || val.allowed === undefined)
                );
                if (isEmpty) delete next[k];
                else next[k] = val;
            }
            return next;
        });
    });

    // Padrões de Cabo - GLOBAL
    const updateStandardsDB = (v) => dbAction(async () => {
        if (!projectOwnerId) return;

        const docRef = doc(db, `artifacts/ftth-production/users/${projectOwnerId}/settings`, 'standards');
        await setDoc(docRef, v);
    });

    // Salvar Cores (Padrões + Favoritas) - GLOBAL
    const updateNodeColorsDB = (settings, favorites) => dbAction(async () => {
        // Usa projectOwnerId para salvar na conta do dono (global)
        if (!projectOwnerId) return;

        const docRef = doc(db, `artifacts/ftth-production/users/${projectOwnerId}/settings`, 'nodeColors');

        await setDoc(docRef, {
            settings: settings,
            favorites: favorites
        }, { merge: true });

        // O listener global atualizará o estado automaticamente
    });

    // --- FUNÇÃO UNIFICADA DE EXCLUSÃO (BATCH) ---
    const batchDelete = (ids) => dbAction(async () => {
        if (!ids || ids.length === 0) return;

        // 1. ATIVA A TELA DE CARREGAMENTO
        setIsProcessing(true);
        setProcessingMessage("Analisando dependências e itens conectados...");

        const allItemIdsToDelete = new Set(ids);

        // --- LÓGICA DE BUSCA (Mantivemos igual) ---
        const getAllDescendants = (rootId) => {
            const children = items.filter(i => i.parentId === rootId);
            let descendants = [];
            children.forEach(child => {
                descendants.push(child.id);
                descendants = [...descendants, ...getAllDescendants(child.id)];
            });
            return descendants;
        };

        ids.forEach(rootId => {
            const descendants = getAllDescendants(rootId);
            descendants.forEach(childId => allItemIdsToDelete.add(childId));
        });

        items.filter(i => i.type === 'CABLE').forEach(cable => {
            if (allItemIdsToDelete.has(cable.fromNode) || allItemIdsToDelete.has(cable.toNode)) {
                allItemIdsToDelete.add(cable.id);
            }
        });

        const connIdsToDelete = new Set();
        connections.forEach(c => {
            if (allItemIdsToDelete.has(c.fromId) || allItemIdsToDelete.has(c.toId)) {
                connIdsToDelete.add(c.id);
            }
        });

        // ------------------------------------------------------------------
        // [NOVO] LÓGICA DE LIMPEZA DO STORAGE (IMAGENS)
        // ------------------------------------------------------------------
        setProcessingMessage("Verificando imagens para exclusão...");

        // 1. Filtra itens da lista de exclusão que possuem fotos
        const itemsWithPhotos = items.filter(i =>
            allItemIdsToDelete.has(i.id) && i.photos && i.photos.length > 0
        );

        if (itemsWithPhotos.length > 0) {
            setProcessingMessage(`Removendo imagens de ${itemsWithPhotos.length} itens...`);

            const imageDeletionPromises = [];

            itemsWithPhotos.forEach(item => {
                item.photos.forEach(photo => {
                    // Só conseguimos apagar se tivermos o 'path'. 
                    // Se for sistema antigo só com URL, o backup não funcionará, mas o código não quebra.
                    if (photo.path) {
                        const imageRef = ref(storage, photo.path);
                        // Adicionamos um catch individual para cada foto.
                        // Se a foto já não existir (404), não queremos travar a exclusão do item.
                        imageDeletionPromises.push(
                            deleteObject(imageRef).catch(err => {
                                console.warn(`Aviso: Não foi possível apagar a imagem ${photo.path}`, err.code);
                            })
                        );
                    }

                    // [CORREÇÃO] Apagar a MINIATURA também (thumbnailPath)
                    // Fotos enviadas após a atualização do sistema possuem este campo.
                    // Fotos antigas não possuem, então o 'if' protege contra erros.
                    if (photo.thumbnailPath) {
                        const thumbRef = ref(storage, photo.thumbnailPath);
                        imageDeletionPromises.push(
                            deleteObject(thumbRef).catch(err => {
                                console.warn(`Aviso: Não foi possível apagar miniatura ${photo.thumbnailPath}`, err.code);
                            })
                        );
                    }
                });
            });

            // Aguarda todas as tentativas de exclusão de imagem antes de prosseguir para o banco
            await Promise.all(imageDeletionPromises);
        }
        // ------------------------------------------------------------------
        // [FIM DA LÓGICA NOVA]
        // ------------------------------------------------------------------

        // Atualiza mensagem para o usuário
        setProcessingMessage(`Excluindo dados: ${allItemIdsToDelete.size} itens e ${connIdsToDelete.size} conexões...`);

        const allProjectsList = [...myProjects, ...sharedProjects];
        const getOwnerIdForProject = (projId) => {
            if (!projId) return projectOwnerId;
            const foundProj = allProjectsList.find(p => p.id === projId);
            return foundProj ? foundProj.ownerId : projectOwnerId;
        };

        const operations = [];

        // --- PREPARAÇÃO DE OPERAÇÕES (Mantido igual) ---

        // A. Conexões
        for (const connId of connIdsToDelete) {
            const conn = connections.find(c => c.id === connId);
            if (conn) {
                let targetProjectId = conn._projectId;
                if (!targetProjectId) {
                    const sourceItem = items.find(i => i.id === conn.fromId);
                    targetProjectId = (sourceItem && sourceItem._projectId) ? sourceItem._projectId : activeProjectId;
                }
                const targetOwner = getOwnerIdForProject(targetProjectId);
                try { await cleanUpClientSignal(conn, targetOwner, targetProjectId); } catch (e) { console.warn(e); }
                if (targetProjectId && targetOwner) {
                    const ref = doc(db, `artifacts/ftth-production/users/${targetOwner}/projects/${targetProjectId}/connections`, connId);
                    operations.push({ type: 'DELETE', ref });
                }
            }
        }

        // B. Settings (Sinais e Labels)
        const settingsUpdates = {};
        for (const itemId of allItemIdsToDelete) {
            const { targetProjectId, targetOwner } = resolveProjectOwnerForItem(itemId);
            if (targetProjectId && targetOwner) {
                const basePath = `artifacts/ftth-production/users/${targetOwner}/projects/${targetProjectId}/settings`;

                // Signals
                const signalsPath = `${basePath}/signals`;
                const signalKeys = Object.keys(signalNames).filter(k => k.startsWith(`${itemId}-`));
                if (signalKeys.length > 0) {
                    if (!settingsUpdates[signalsPath]) settingsUpdates[signalsPath] = {};
                    signalKeys.forEach(k => settingsUpdates[signalsPath][k] = deleteField());
                }
                // PortLabels
                const labelsPath = `${basePath}/portLabels`;
                const labelKeys = Object.keys(portLabels).filter(k => k.startsWith(`${itemId}-`));
                if (labelKeys.length > 0) {
                    if (!settingsUpdates[labelsPath]) settingsUpdates[labelsPath] = {};
                    labelKeys.forEach(k => settingsUpdates[labelsPath][k] = deleteField());
                }
            }
        }
        Object.entries(settingsUpdates).forEach(([path, fields]) => {
            const ref = doc(db, path);
            operations.push({ type: 'UPDATE', ref, data: fields });
        });

        // C. Itens Físicos
        for (const itemId of allItemIdsToDelete) {
            const item = items.find(i => i.id === itemId);
            if (item) {
                let targetProjectId = item._projectId;
                if (!targetProjectId && item.parentId) {
                    const parent = items.find(p => p.id === item.parentId);
                    if (parent) targetProjectId = parent._projectId;
                }
                if (!targetProjectId) targetProjectId = activeProjectId;

                const targetOwner = getOwnerIdForProject(targetProjectId);
                if (targetProjectId && targetOwner) {
                    const ref = doc(db, `artifacts/ftth-production/users/${targetOwner}/projects/${targetProjectId}/items`, itemId);
                    operations.push({ type: 'DELETE', ref });
                }
            }
        }

        // --- EXECUÇÃO EM FATIAS (Mantido igual) ---
        const CHUNK_SIZE = 450;
        const totalBatches = Math.ceil(operations.length / CHUNK_SIZE);
        let batchCount = 0;

        try {
            for (let i = 0; i < operations.length; i += CHUNK_SIZE) {
                batchCount++;
                setProcessingMessage(`Excluindo registros: Lote ${batchCount} de ${totalBatches}...`);

                const chunk = operations.slice(i, i + CHUNK_SIZE);
                const batch = writeBatch(db);

                chunk.forEach(op => {
                    if (op.type === 'DELETE') batch.delete(op.ref);
                    if (op.type === 'UPDATE') batch.set(op.ref, op.data, { merge: true });
                });

                await batch.commit();
                await new Promise(r => setTimeout(r, 100));
            }

            openAlert("Sucesso", "Limpeza concluída.");

        } catch (error) {
            console.error("Erro crítico no batchDelete:", error);
            openAlert("Erro", "Falha durante a exclusão. Verifique sua conexão.");
        } finally {
            setIsProcessing(false);
            setProcessingMessage('');

            if (detailId && allItemIdsToDelete.has(detailId)) {
                setDetailId(null);
            }
        }
    });

    // Função auxiliar para abrir modal de edição
    const openEditModal = (
        t, iv, cb, ic, scp,
        isObject = false,
        initialIcon = null,
        initialType = null,
        initialPorts = 0,
        initialUplinks = 4,
        initialInterfaces = null,
        initialTags = [],
        availableTags = [],
        initialSpecs = {}
    ) => {
        setEditModalConfig({
            title: t,
            initialValue: iv,
            initialColor: ic,
            showColorPicker: scp,
            favoriteColors: favoriteColors,
            isObject: isObject,
            initialIcon: initialIcon,
            initialType: initialType,
            initialPorts: initialPorts,
            initialUplinks: initialUplinks,
            initialInterfaces: initialInterfaces,
            initialTags: initialTags,
            availableTags: availableTags,
            initialSpecs: initialSpecs,
            onConfirm: (val, col, icon, type, ports, uplinks, interfaces, tags, specs) => {
                cb(val, col, icon, type, ports, uplinks, interfaces, tags, specs);
                setEditModalConfig(null);
            }
        });
    };

    const openInfoModal = (t, l) => setInfoModalConfig({ title: t, lines: l, onClose: () => setInfoModalConfig(null) });

    const openConfirm = (t, m, onC, onCan) => setConfirmConfig({
        title: t,
        message: m,
        onConfirm: () => { if (onC) onC(); setConfirmConfig(null); },
        onCancel: () => { if (onCan) onCan(); setConfirmConfig(null); }
    });

    const openAlert = (t, m, onCl) => setAlertConfig({
        title: t,
        message: m,
        onClose: () => { if (onCl) onCl(); setAlertConfig(null); }
    });

    // Logout
    const handleLogout = async () => {
        try {
            setIsProfileOpen(false);
            // No Android nativo, encerra também a sessão do plugin para permitir escolher outra conta Google
            if (Capacitor.isNativePlatform()) {
                await FirebaseAuthentication.signOut().catch(() => {});
            }
            // Chama o logout oficial do Firebase passando a instância auth
            await signOut(auth);
            // Limpa o estado do usuário localmente para forçar a tela de login aparecer
            setUser(null);
        } catch (error) {
            openAlert("Erro", "Falha ao desconectar.");
        }
    };

    // --- FUNÇÕES DE PERFIL ---
    const handleUpdateProfileName = async (newName) => {
        if (!auth.currentUser || !newName.trim()) return;
        try {
            await updateProfile(auth.currentUser, { displayName: newName });
            // Sincroniza perfil no Firestore
            await syncUserProfile({ ...auth.currentUser, displayName: newName });
            openAlert("Sucesso", "Nome de perfil atualizado!");
            // Força atualização do estado local do usuário
            setUser({ ...auth.currentUser, displayName: newName });
        } catch (error) {
            console.error(error);
            openAlert("Erro", "Não foi possível atualizar o nome.");
        }
    };

    const handleUpdatePhoto = async (file) => {
        if (!auth.currentUser || !file) return;
        setUploadingPhoto(true);
        try {
            const fileRef = ref(storage, `artifacts/ftth-production/users/${auth.currentUser.uid}/profilePicture`);
            await uploadBytes(fileRef, file);
            const photoURL = await getDownloadURL(fileRef);

            await updateProfile(auth.currentUser, { photoURL });
            // Sincroniza perfil no Firestore
            await syncUserProfile({ ...auth.currentUser, photoURL });

            setUser({ ...auth.currentUser, photoURL });
            openAlert("Sucesso", "Foto de perfil atualizada!");
        } catch (error) {
            console.error("Erro ao atualizar foto:", error);
            openAlert("Erro", "Não foi possível atualizar a foto de perfil.");
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleDeletePhoto = async () => {
        if (!auth.currentUser || !auth.currentUser.photoURL) return;
        setUploadingPhoto(true);
        try {
            const fileRef = ref(storage, `artifacts/ftth-production/users/${auth.currentUser.uid}/profilePicture`);
            await deleteObject(fileRef);
            await updateProfile(auth.currentUser, { photoURL: "" });
            setUser({ ...auth.currentUser, photoURL: "" });
            openAlert("Sucesso", "Foto de perfil removida!");
        } catch (error) {
            console.error("Erro ao remover foto:", error);
            // Fallback in case the file doesn't exist but the profile still has the URL
            await updateProfile(auth.currentUser, { photoURL: "" });
            setUser({ ...auth.currentUser, photoURL: "" });
            openAlert("Sucesso", "Foto de perfil removida!");
        } finally {
            setUploadingPhoto(false);
        }
    };

    const handleUpdatePassword = async (newPass) => {
        if (!auth.currentUser || !newPass || newPass.length < 8) {
            openAlert("Atenção", "A senha deve ter pelo menos 8 caracteres.");
            return;
        }

        // SEGURANÇA BÁSICA: Firebase exige login MUITO recente para ações destrutivas (geralmente < 5 minutos)
        // Se já passou desse tempo, a gente bloqueia ANTES mesmo de mandar a requisição e travar no console.
        const lastSignInStr = auth.currentUser.metadata.lastSignInTime;
        if (lastSignInStr) {
            const lastSignIn = new Date(lastSignInStr).getTime();
            const diffMinutes = (new Date().getTime() - lastSignIn) / 60000;
            if (diffMinutes > 5) {
                openAlert("Segurança", "Para mudar a senha, faça logout e login novamente agora mesmo e volte para tentar.");
                return;
            }
        }

        try {
            await updatePassword(auth.currentUser, newPass);

            openAlert(
                'Sucesso',
                'Senha alterada! Você será desconectado automaticamente, realize login novamente.',
                () => {
                    setIsProfileOpen(false);
                    handleLogout();
                }
            );
        } catch (error) {
            console.error(error);
            if (error.code === 'auth/requires-recent-login') {
                openAlert("Segurança", "Para mudar a senha, faça logout e login novamente antes de tentar.");
            } else {
                openAlert("Erro", "Falha ao atualizar senha.");
            }
        }
    };

    // Excluir usuario e todos os dados
    const handleDeleteAccountFull = async () => {
        if (!auth.currentUser) return;

        // SEGURANÇA BÁSICA: DeleteUser() do Firebase requer que o login tenha ocorrido nos últimos minutos.
        // Se a gente deixar tentar passar para tentar apagar, corremos o risco de nossa função deletar todos os bancos de dados
        // mas falhar no deleteUser, deixando a conta viva sem nenhum dado e em um limbo inacessivel.
        // Então bloqueamos logo de cara:
        const lastSignInStr = auth.currentUser.metadata.lastSignInTime;
        if (lastSignInStr) {
            const lastSignIn = new Date(lastSignInStr).getTime();
            const diffMinutes = (new Date().getTime() - lastSignIn) / 60000;
            if (diffMinutes > 5) {
                openAlert("Segurança", "Para sua segurança, a exclusão da conta só pode ser feita logo após o login. Faça Logout, entre novamente agora mesmo e volte para excluir.");
                return;
            }
        }

        openConfirm(
            "Excluir Conta",
            "ATENÇÃO: Isso apagará TODOS os seus dados e sua conta permanentemente. Deseja continuar?",
            async () => {
                setIsLoading(true); // Bloqueia a tela

                try {
                    const uid = auth.currentUser.uid;

                    // 1. APAGAR TODOS OS PROJETOS (inclui itens, imagens, conexões e configurações de cada um)
                    // pegamos do estado local myProjects (todos os projetos onde o usuário é o dono)
                    for (const proj of myProjects) {
                        try {
                            // Utilizamos performDeleteProject que agora também apaga imagens!
                            await performDeleteProject(proj.id);
                        } catch (err) {
                            console.warn("Erro ao apagar projeto durante a exclusão da conta. Ignorando e continuando...", err);
                        }
                    }

                    // 2. LIMPAR CONFIGURAÇÕES GLOBAIS (Settings)
                    const settingsToDelete = [
                        'signals',
                        'nodeColors',
                        'portLabels',
                        'standards',
                        'mapConfig'
                    ];

                    const deleteSettingsPromises = settingsToDelete.map(docName =>
                        deleteDoc(doc(db, `artifacts/ftth-production/users/${uid}/settings`, docName)).catch(() => { })
                    );
                    await Promise.all(deleteSettingsPromises);

                    // 3. APAGAR PERFIL DE USUÁRIO E ROOT (Tenta apagar pelo menos para não deixar sujeira vazia)
                    await deleteDoc(doc(db, `artifacts/ftth-production/userProfiles`, uid)).catch(() => { });
                    await deleteDoc(doc(db, `artifacts/ftth-production/users`, uid)).catch(() => { });

                    // 4. FINALMENTE: APAGAR USUÁRIO DO AUTH
                    await deleteUser(auth.currentUser);

                    openAlert("Conta Excluída", "Conta e todos os dados foram excluídos com sucesso.");

                } catch (error) {
                    console.error("Erro ao excluir conta:", error);

                    if (error.code === 'auth/requires-recent-login') {
                        openAlert("Segurança", "Para excluir a conta, faça Logout e Login novamente e tente imediatamente.");
                    } else {
                        openAlert("Erro", "Ocorreu um erro, mas partes dos dados podem ter sido apagadas. Verifique o console.");
                    }
                } finally {
                    // CORREÇÃO: Garante que a tela de carregamento suma SEMPRE
                    setIsLoading(false);
                    setUser(null); // Força a limpeza do estado local para exibir o AuthScreen
                }
            }
        );
    };

    const handleAddSlotConfirm = async (name, portCount) => {
        if (!slotModalConfig) return;
        const { item, type, onCustomSave } = slotModalConfig;

        // Recupera o item mais atual (no rascunho ou no estado global)
        const currentItem = onCustomSave ? item : items.find(i => i.id === item.id);
        if (!currentItem) return;

        try {
            if (type === 'OLT') {
                const newInterface = {
                    id: Date.now(),
                    name: name,
                    portCount: parseInt(portCount)
                };
                const updatedInterfaces = [...(currentItem.interfaces || []), newInterface];
                const updated = { ...currentItem, interfaces: updatedInterfaces };
                if (onCustomSave) onCustomSave(updated);
                else await saveItem(updated);
            }
            else if (type === 'DIO') {
                const newCard = {
                    id: Date.now(),
                    name: name,
                    portCount: parseInt(portCount)
                };
                const updatedCards = [...(currentItem.cards || []), newCard];
                const updated = { ...currentItem, cards: updatedCards };
                if (onCustomSave) onCustomSave(updated);
                else await saveItem(updated);
            }
        } catch (error) {
            console.error(error);
            openAlert("Erro", "Falha ao adicionar slot.");
        } finally {
            setSlotModalConfig(null);
        }
    };

    const renameItem = (id, oldName) => {
        const item = items.find(i => i.id === id);
        if (!item || item._readOnly || (item._projectId && isProjectReadOnly(item._projectId))) return;

        // REGRA DE OURO: O targetProjectId pertence ao item. Fallback apenas se o item for órfão na UI (raro)
        const targetProjectId = item._projectId || activeProjectId;

        // Reconstrói o formato de tags que o ItemModal compreende, a partir dos IDs do item
        const itemTagsList = (item.tags || [])
            .map(tId => projectTags[tId])
            .filter(Boolean)
            .map(t => ({ id: t.id, name: t.name }));
        const cleanTargetProjectId = String(targetProjectId || '').trim();
        const cleanActiveProjectId = String(activeProjectId || '').trim();
        const availableTagsList = Object.values(projectTags).filter(t => {
            const pId = String(t._projectId || '').trim();
            return pId === cleanTargetProjectId || pId === cleanActiveProjectId;
        });

        // Se for uma área, usa o AreaModal
        if (item.type === 'AREA') {
            setAreaModalConfig({
                id: item.id,
                projectId: item._projectId,
                defaultName: item.name,
                color: item.color,
                colorOpacity: item.colorOpacity,
                fillColor: item.fillColor,
                fillOpacity: item.fillOpacity,
                tags: itemTagsList,
                specs: item.specs || {},
                positions: item.positions
            });
            return;
        }

        const initialColor = item.color ||
            (item.type === 'CABLE' ? item.color :
                (nodeColorSettings && nodeColorSettings[item.type]) ||
                ITEM_TYPES[item.type]?.defaultColor || '#000000');

        const showPicker = item.type === 'CABLE' || ['POP', 'CEO', 'CTO', 'TOWER', 'POST', 'OBJECT'].includes(item.type);

        openEditModal(
            "Editar Item",            // 1. Título
            oldName,                  // 2. Valor Inicial

            // 3. CALLBACK
            async (newName, newColor, newIcon, newType, newPorts, newUplinks, newInterfaces, newTags, newSpecs) => {

                const allProjects = [...myProjects, ...sharedProjects];
                const targetProj = allProjects.find(p => p.id === targetProjectId);
                const ownerId = targetProj ? targetProj.ownerId : projectOwnerId;

                // Processa antes de salvar
                const processedTagIds = await processAndSaveTags(newTags, targetProjectId, ownerId);

                const updatedItem = {
                    ...item, name: newName, color: newColor,
                    ...(newIcon ? { iconType: newIcon } : {}), ...(newType ? { type: newType } : {}),
                    tags: processedTagIds,
                    specs: newSpecs || null,
                };

                // Salva interfaces/cards da OLT ou DIO
                if (item.type === 'OLT' && newInterfaces) {
                    updatedItem.interfaces = newInterfaces.map(i => ({
                        ...i,
                        portCount: parseInt(i.portCount) || 0
                    }));
                    updatedItem.uplinks = parseInt(newUplinks) || 0;
                }
                if (item.type === 'DIO' && newInterfaces) {
                    updatedItem.cards = newInterfaces.map(i => ({
                        ...i,
                        portCount: parseInt(i.portCount) || 0
                    }));
                }

                // Salva fibras do cabo
                if (item.type === 'CABLE') {
                    updatedItem.ports = parseInt(newPorts) || 0;
                }

                // Salva ratio do splitter
                if (item.type === 'SPLITTER') {
                    updatedItem.ports = parseInt(newPorts) || 0;
                }

                // Salva portas de devices simples
                if (['SWITCH', 'POE', 'ROUTER', 'CAMERA'].includes(item.type)) {
                    updatedItem.ports = parseInt(newPorts) || 0;
                }

                saveItem(updatedItem);
            },

            initialColor,             // 4. Cor Inicial
            showPicker,               // 5. Mostrar ColorPicker
            item.type === 'OBJECT',   // 7. isObject
            item.iconType,            // 8. initialIcon
            item.type,                // 9. initialType
            item.ports || 0,      // 10. initialPorts
            item.uplinks || 4,      // 11. initialUplinks
            item.interfaces || item.cards || null, // 12. initialInterfaces
            itemTagsList,             // 13. initialTags (Lista de objetos {id, name})
            availableTagsList,        // 14. availableTags (Lista completa para busca)
            item.specs || {}          // 15. initialSpecs
        );
    };

    const deleteItem = (id) => {
        const targetItem = items.find(i => i.id === id);
        if (!targetItem || targetItem._readOnly || (targetItem._projectId && isProjectReadOnly(targetItem._projectId))) return;

        // 1. VERIFICAÇÃO DE CABOS (Proteção de Topologia)
        // Se houver algum cabo chegando ou saindo deste nó, bloqueia.
        const attachedCables = items.filter(i => i.type === 'CABLE' && (i.fromNode === id || i.toNode === id));

        if (attachedCables.length > 0) {
            openAlert(
                "Ação Bloqueada",
                `Não é possível excluir este item pois ele possui ${attachedCables.length} cabo(s) conectado(s). Desfaça as conexões dos cabos primeiro.`
            );
            return;
        }

        // 2. VERIFICAÇÃO DE CLIENTES (Proteção de Clientes)
        // Verifica se há clientes conectados em qualquer equipamento DENTRO desta caixa (ex: Splitters)

        // Pega o ID da própria caixa + IDs de tudo que está dentro dela (Splitters, DIOs, etc)
        const internalIds = items.filter(i => i.parentId === id).map(i => i.id);
        const allRelatedIds = [id, ...internalIds];

        // Procura se existe alguma conexão ativa ligando esta caixa a um Cliente
        const hasClientConnection = connections.some(c => {
            // Verifica se um dos lados da conexão pertence a esta caixa
            const isFromBox = allRelatedIds.includes(c.fromId);
            const isToBox = allRelatedIds.includes(c.toId);

            // Se sai da caixa e vai para um Cliente
            if (isFromBox && !isToBox) {
                const target = items.find(i => i.id === c.toId);
                return target && target.type === 'CLIENT';
            }
            // Se (raramente) sai de um Cliente e entra na caixa
            if (isToBox && !isFromBox) {
                const source = items.find(i => i.id === c.fromId);
                return source && source.type === 'CLIENT';
            }
            return false;
        });

        if (hasClientConnection) {
            openAlert(
                "Ação Bloqueada",
                "Não é possível excluir este item pois existem Clientes conectados a ele. Desconecte os clientes ou remova os drops primeiro."
            );
            return;
        }

        // 3. SE PASSOU NAS VERIFICAÇÕES, CONFIRMA A EXCLUSÃO
        openConfirm("Remover Item", "Tem certeza que deseja excluir este item permanentemente?", async () => {
            if (internalIds.length > 0) {
                setIsProcessing(true);
                setProcessingProgress(null);
                setProcessingMessage(`Excluindo "${targetItem.name || 'item'}" e ${internalIds.length} item(ns) interno(s)...`);
            }
            try {
                await deleteItemDB(id);
                if (detailId === id) setDetailId(null);
            } finally {
                if (internalIds.length > 0) {
                    setIsProcessing(false);
                    setProcessingMessage('');
                    setProcessingProgress(null);
                }
            }
        });
    };

    const handleClientFinish = async (portSelection) => {
        const { ctoNode, name, existingClientId } = clientWizard.data;

        if (!ctoNode) return;

        try {
            let finalClientId = existingClientId;
            let finalClientName = name;

            if (!finalClientId) {
                finalClientName = name || "Novo Cliente";

                let lat = ctoNode.lat ?? null;
                let lng = ctoNode.lng ?? null;

                // Lê a coordenada geográfica salva ao clicar no mapa
                if (newClientPosition && newClientPosition.lat !== undefined && newClientPosition.lng !== undefined) {
                    lat = newClientPosition.lat;
                    lng = newClientPosition.lng;
                }

                const newClient = {
                    id: Date.now().toString(),
                    type: 'CLIENT',
                    lat,
                    lng,
                    name: finalClientName,
                    ports: 1,
                    color: '#ec4899'
                };

                await saveItem(newClient);
                finalClientId = newClient.id;

                // Limpa a memória depois de usar
                setNewClientPosition(null);
            }

            // ... Lógica de Conexão (Mantida igual) ...
            let sourceId = ctoNode.id;
            let sourcePort = portSelection;

            if (typeof portSelection === 'object' && portSelection !== null) {
                if (portSelection.splitterId) {
                    sourceId = portSelection.splitterId;
                    sourcePort = portSelection.id;
                } else {
                    sourcePort = portSelection.id ?? 0;
                }
            }

            const newConnection = {
                id: Date.now().toString() + '_conn',
                type: 'DROP',
                fromId: sourceId,
                fromPort: sourcePort,
                fromSide: 'A',
                toId: finalClientId,
                toPort: 0,
                toSide: 'A'
            };

            await saveConnection(newConnection);

            // ... Lógica de Sinal (Mantida igual) ...
            const signalKey = `${sourceId}-${sourcePort}`;
            const currentData = signalNames[signalKey];
            let localSignals = [];
            let currentAllowed = null;
            if (currentData) {
                if (Array.isArray(currentData)) { localSignals = [...currentData]; }
                else if (typeof currentData === 'object') { localSignals = Array.isArray(currentData.local) ? [...currentData.local] : []; currentAllowed = currentData.allowed || null; }
                else if (typeof currentData === 'string') { localSignals = [{ id: 'legacy', name: currentData }]; }
            }
            const alreadyExists = localSignals.some(s => s.name && s.name.includes(finalClientName));
            if (!alreadyExists) {
                const newSignal = { id: `client-${finalClientId}`, name: `${finalClientName}`, type: 'GPON' };
                const newConfig = { local: [...localSignals, newSignal], allowed: currentAllowed };
                await updateSignalDB({ [signalKey]: newConfig }, sourceId);
            }

            openAlert("Sucesso", existingClientId ? "Cliente reconectado!" : "Cliente criado com sucesso!");

        } catch (error) {
            console.error("Erro ao finalizar cliente:", error);
            openAlert("Erro", "Falha ao salvar conexão.");
        } finally {
            setClientWizard({ step: null, data: {} });
        }
    };

    // const handlePhotoUpload = async (item, filesInput) => {
    //     if (!user || !filesInput) return;
    //     setUploadingPhoto(true);
    //     try {
    //         // --- CORREÇÃO: Descobrir o Dono Real do Item ---
    //         // 1. Identifica o projeto do item (ou usa o ativo como fallback)
    //         const targetProjectId = item._projectId || activeProjectId;

    //         // 2. Busca os dados desse projeto na lista unificada
    //         const allProjects = [...myProjects, ...sharedProjects];
    //         const targetProjectData = allProjects.find(p => p.id === targetProjectId);

    //         // 3. Define o ID do Dono para salvar na pasta correta no Storage
    //         const targetOwnerId = targetProjectData ? targetProjectData.ownerId : projectOwnerId;
    //         // -----------------------------------------------

    //         // Prepara a lista de arquivos
    //         const files = filesInput.length !== undefined && typeof filesInput !== 'string'
    //             ? Array.from(filesInput)
    //             : [filesInput];

    //         const newPhotos = [];

    //         // 2. Faz o upload usando o targetOwnerId no caminho
    //         await Promise.all(files.map(async (file) => {
    //             // CAMINHO CORRIGIDO: Usa targetOwnerId em vez de projectOwnerId
    //             const path = `users/${targetOwnerId}/images/${item.id}/${Date.now()}_${file.name}`;

    //             const storageRef = ref(storage, path);
    //             const snapshot = await uploadBytes(storageRef, file);
    //             const url = await getDownloadURL(snapshot.ref);

    //             newPhotos.push({
    //                 url,
    //                 path, // Guardamos o caminho completo para poder deletar depois
    //                 date: new Date().toISOString(),
    //                 id: Date.now().toString() + Math.random().toString().slice(2, 5),
    //                 uploadedBy: user.uid // Audit: quem enviou a foto
    //             });
    //         }));

    //         // 3. Atualiza o banco DEPOIS que todas subirem
    //         const currentPhotos = item.photos || [];
    //         const updatedItem = { ...item, photos: [...currentPhotos, ...newPhotos] };

    //         // O saveItem já foi corrigido anteriormente, então ele vai salvar
    //         // os metadados (links das fotos) no projeto correto automaticamente.
    //         await saveItem(updatedItem);

    //         // Atualiza o modal localmente
    //         setPhotoModalData(updatedItem);

    //     } catch (error) {
    //         console.error("Erro no upload:", error);
    //         openAlert("Erro", "Falha ao enviar algumas imagens.");
    //     } finally {
    //         setUploadingPhoto(false);
    //     }
    // };
    const handlePhotoUpload = async (item, filesInput) => {
        if (!user || !filesInput) return;
        setUploadingPhoto(true);
        try {
            // --- Lógica de identificação de Dono (Mantida igual) ---
            const targetProjectId = item._projectId || activeProjectId;
            const allProjects = [...myProjects, ...sharedProjects];
            const targetProjectData = allProjects.find(p => p.id === targetProjectId);
            const targetOwnerId = targetProjectData ? targetProjectData.ownerId : projectOwnerId;

            // Prepara a lista de objetos { original, thumbnail } que veio do modal
            const files = filesInput.length !== undefined && typeof filesInput !== 'string'
                ? Array.from(filesInput)
                : [filesInput];

            const newPhotos = [];

            // Faz o upload de ambos os arquivos (Original e Miniatura)
            await Promise.all(files.map(async (fileObj) => {

                // 1. Extrai os arquivos (com fallback caso receba um File normal por acidente)
                const isOptimized = fileObj.original && fileObj.thumbnail;
                const originalFile = isOptimized ? fileObj.original : fileObj;
                const thumbnailFile = isOptimized ? fileObj.thumbnail : null;

                const baseTimestamp = Date.now();

                // 2. Caminho e Upload da Foto ORIGINAL
                const originalPath = `users/${targetOwnerId}/images/${item.id}/${baseTimestamp}_${originalFile.name}`;
                const originalRef = ref(storage, originalPath);
                const originalSnapshot = await uploadBytes(originalRef, originalFile);
                const originalUrl = await getDownloadURL(originalSnapshot.ref);

                let thumbnailUrl = null;
                let thumbnailPath = null;

                // 3. Caminho e Upload da MINIATURA (se existir)
                if (thumbnailFile) {
                    thumbnailPath = `users/${targetOwnerId}/images/${item.id}/${baseTimestamp}_${thumbnailFile.name}`;
                    const thumbnailRef = ref(storage, thumbnailPath);
                    const thumbnailSnapshot = await uploadBytes(thumbnailRef, thumbnailFile);
                    thumbnailUrl = await getDownloadURL(thumbnailSnapshot.ref);
                }

                // 4. Salva TUDO no banco de dados
                newPhotos.push({
                    url: originalUrl, // Usado pelo seu Viewer em tela cheia
                    path: originalPath,
                    thumbnailUrl: thumbnailUrl || originalUrl, // Usado na grid (se não tiver thumb, usa original)
                    thumbnailPath: thumbnailPath, // Precisamos guardar para poder deletar depois!
                    date: new Date().toISOString(),
                    id: baseTimestamp.toString() + Math.random().toString().slice(2, 5),
                    uploadedBy: user.uid // Audit: quem enviou a foto
                });
            }));

            // Atualiza o banco DEPOIS que todas subirem
            const currentPhotos = item.photos || [];
            const updatedItem = { ...item, photos: [...currentPhotos, ...newPhotos] };

            await saveItem(updatedItem);

            // Atualiza o modal localmente
            setPhotoModalData(updatedItem);

        } catch (error) {
            console.error("Erro no upload:", error);
            openAlert("Erro", "Falha ao enviar algumas imagens.");
        } finally {
            setUploadingPhoto(false);
        }
    };

    // const handlePhotoDelete = async (item, photoToDelete) => {
    //     if (!user) return;
    //     openConfirm("Excluir Foto", "Tem certeza que deseja apagar esta foto permanentemente?", async () => {
    //         try {
    //             // 1. Tenta apagar do Storage (bucket)
    //             try {
    //                 const imageRef = ref(storage, photoToDelete.path);
    //                 await deleteObject(imageRef);
    //             } catch (storageError) {
    //                 // --- AQUI ESTÁ A CORREÇÃO DO BACKUP ---
    //                 // Se o erro for 'object-not-found', significa que a imagem não existe mais fisicamente.
    //                 // Nós ignoramos esse erro e deixamos o código continuar para apagar o link do banco.
    //                 if (storageError.code === 'storage/object-not-found') {
    //                     console.warn("Imagem fantasma: não encontrada no storage, removendo apenas referência.");
    //                 } else {
    //                     // Se for outro erro (ex: sem permissão), paramos tudo
    //                     throw storageError;
    //                 }
    //             }

    //             // 2. Apagar referência do Firestore (Banco de Dados)
    //             const currentPhotos = item.photos || [];
    //             const updatedPhotos = currentPhotos.filter(p => p.id !== photoToDelete.id);
    //             const updatedItem = { ...item, photos: updatedPhotos };

    //             await saveItem(updatedItem);
    //             setPhotoModalData(updatedItem);

    //         } catch (error) {
    //             console.error("Erro ao excluir:", error);
    //             openAlert("Erro", "Falha ao excluir imagem.");
    //         }
    //     });
    // };
    const handlePhotoDelete = async (item, photoToDelete) => {
        if (!user) return;
        openConfirm("Excluir Foto", "Tem certeza que deseja apagar esta foto permanentemente?", async () => {
            try {

                // --- NOVA FUNÇÃO AUXILIAR ---
                // Tenta apagar do Storage e lida com o erro de "fantasma" automaticamente
                const safeDeleteFromStorage = async (path) => {
                    if (!path) return; // Se não tiver caminho (ex: foto antiga sem thumbnail), não faz nada

                    try {
                        const imageRef = ref(storage, path);
                        await deleteObject(imageRef);
                    } catch (storageError) {
                        if (storageError.code === 'storage/object-not-found') {
                            console.warn(`Imagem fantasma: não encontrada no storage (${path}). Removendo apenas referência.`);
                        } else {
                            // Se for outro erro (ex: sem permissão), joga pra cima para cair no catch principal
                            throw storageError;
                        }
                    }
                };

                // 1. Apaga a foto ORIGINAL do bucket
                await safeDeleteFromStorage(photoToDelete.path);

                // 2. Apaga a MINIATURA do bucket (se existir)
                await safeDeleteFromStorage(photoToDelete.thumbnailPath);

                // 3. Apagar referência do Firestore (Banco de Dados)
                const currentPhotos = item.photos || [];
                const updatedPhotos = currentPhotos.filter(p => p.id !== photoToDelete.id);
                const updatedItem = { ...item, photos: updatedPhotos };

                await saveItem(updatedItem);
                setPhotoModalData(updatedItem);

            } catch (error) {
                console.error("Erro ao excluir:", error);
                openAlert("Erro", "Falha ao excluir imagem.");
            }
        });
    };

    // --- Função para apagar várias fotos ---
    // const handleBatchPhotoDelete = async (item, photosToDelete) => {
    //     if (!user || !photosToDelete || photosToDelete.length === 0) return;

    //     openConfirm("Excluir Fotos", `Tem a certeza que deseja apagar ${photosToDelete.length} fotos?`, async () => {
    //         try {
    //             // 1. Apagar do Storage (Loop)
    //             // Usamos map para criar um array de promessas e esperar todas terminarem
    //             await Promise.all(photosToDelete.map(async (photo) => {
    //                 try {
    //                     const imageRef = ref(storage, photo.path);
    //                     await deleteObject(imageRef);
    //                 } catch (storageError) {
    //                     // Ignora erro se a imagem já não existir (Fantasma)
    //                     if (storageError.code !== 'storage/object-not-found') {
    //                         console.error(`Erro ao apagar ${photo.path}:`, storageError);
    //                     }
    //                 }
    //             }));

    //             // 2. Apagar referências do Banco de Dados
    //             // Criamos um Set com os IDs que vamos apagar para facilitar a filtragem
    //             const idsToDelete = new Set(photosToDelete.map(p => p.id));

    //             const currentPhotos = item.photos || [];
    //             // Mantém apenas as fotos que NÃO estão na lista de exclusão
    //             const updatedPhotos = currentPhotos.filter(p => !idsToDelete.has(p.id));

    //             const updatedItem = { ...item, photos: updatedPhotos };

    //             await saveItem(updatedItem);
    //             setPhotoModalData(updatedItem); // Atualiza o modal aberto

    //             openAlert("Sucesso", "Fotos excluídas com sucesso.");

    //         } catch (error) {
    //             console.error("Erro na exclusão em massa:", error);
    //             openAlert("Erro", "Falha ao excluir algumas imagens.");
    //         }
    //     });
    // };
    const handleBatchPhotoDelete = async (item, photosToDelete) => {
        if (!user || !photosToDelete || photosToDelete.length === 0) return;

        openConfirm("Excluir Fotos", `Tem a certeza que deseja apagar ${photosToDelete.length} fotos?`, async () => {
            setIsProcessing(true);
            setProcessingProgress(5);
            setProcessingMessage(`Excluindo 0 de ${photosToDelete.length} fotos...`);
            try {
                // --- FUNÇÃO AUXILIAR DE SEGURANÇA ---
                const safeDeleteFromStorage = async (path) => {
                    if (!path) return; // Ignora se não houver caminho
                    try {
                        const imageRef = ref(storage, path);
                        await deleteObject(imageRef);
                    } catch (storageError) {
                        // Ignora erro se a imagem já não existir (Fantasma)
                        if (storageError.code !== 'storage/object-not-found') {
                            console.error(`Erro ao apagar ${path}:`, storageError);
                        } else {
                            console.warn(`Imagem fantasma limpa: ${path}`);
                        }
                    }
                };

                // 1. Apagar do Storage com progresso real
                let deletedPhotosCount = 0;
                const totalPhotos = photosToDelete.length;
                for (const photo of photosToDelete) {
                    await safeDeleteFromStorage(photo.path);
                    await safeDeleteFromStorage(photo.thumbnailPath);
                    deletedPhotosCount++;
                    const pct = Math.min(92, Math.round((deletedPhotosCount / totalPhotos) * 90));
                    setProcessingProgress(pct);
                    setProcessingMessage(`Excluindo fotos (${deletedPhotosCount} de ${totalPhotos})...`);
                }

                // 2. Apagar referências do Banco de Dados
                setProcessingProgress(95);
                setProcessingMessage('Atualizando registro do item...');
                const idsToDelete = new Set(photosToDelete.map(p => p.id));

                const currentPhotos = item.photos || [];
                const updatedPhotos = currentPhotos.filter(p => !idsToDelete.has(p.id));

                const updatedItem = { ...item, photos: updatedPhotos };

                await saveItem(updatedItem);
                setPhotoModalData(updatedItem); // Atualiza o modal aberto

                setProcessingProgress(100);
                openAlert("Sucesso", "Fotos excluídas com sucesso.");

            } catch (error) {
                console.error("Erro na exclusão em massa:", error);
                openAlert("Erro", "Falha ao excluir algumas imagens.");
            } finally {
                setIsProcessing(false);
                setProcessingMessage('');
                setProcessingProgress(null);
            }
        });
    };

    const [lastCableClickCoords, setLastCableClickCoords] = useState(null);

    const splitCable = (cableId) => {
        const cable = items.find(i => i.id === cableId);
        if (!cable) return;
        setSplitModalData({ cableId, cableName: cable.name });
    };

    const executeSplitCable = async (isCaraACara) => {
        if (!splitModalData) return;
        const { cableId } = splitModalData;
        setSplitModalData(null);

        const cable = items.find(i => i.id === cableId);
        if (!cable) return;

        try {
            // 1. Identificar pontas
            const nodeA = items.find(i => i.id === cable.fromNode);
            const nodeB = items.find(i => i.id === cable.toNode);
            if (!nodeA || !nodeB) return;

            const existingConnections = connections.filter(c => c.fromId === cableId || c.toId === cableId);

            // 1.5. Determinar os Waypoints Originais e divisão geográfica
            const originalWaypoints = cable.waypoints || [];
            let splitIndex = -1; // -1 significa que vai pegar tudo no cable1 por padrão ou meio a meio

            let finalLat = null;
            let finalLng = null;

            if (lastCableClickCoords) {
                finalLat = lastCableClickCoords.lat;
                finalLng = lastCableClickCoords.lng;
                setLastCableClickCoords(null);

                // Algoritmo matemático para achar em qual segmento do cabo poligonal ocorreu o clique
                if (originalWaypoints.length > 0 && nodeA.lat && nodeB.lat) {
                    const vertices = [
                        { lat: nodeA.lat, lng: nodeA.lng },
                        ...originalWaypoints,
                        { lat: nodeB.lat, lng: nodeB.lng }
                    ];

                    // Função auxiliar de distância Ponto a Segmento
                    const distToSegmentSquared = (p, v, w) => {
                        const l2 = (w.lat - v.lat) ** 2 + (w.lng - v.lng) ** 2;
                        if (l2 === 0) return (p.lat - v.lat) ** 2 + (p.lng - v.lng) ** 2;
                        let t = ((p.lat - v.lat) * (w.lat - v.lat) + (p.lng - v.lng) * (w.lng - v.lng)) / l2;
                        t = Math.max(0, Math.min(1, t));
                        return (p.lat - (v.lat + t * (w.lat - v.lat))) ** 2 + (p.lng - (v.lng + t * (w.lng - v.lng))) ** 2;
                    };

                    let minDist = Infinity;
                    let bestSegmentIndex = -1;

                    // Itera sobre todas as "fatias" de pares de vértices
                    for (let i = 0; i < vertices.length - 1; i++) {
                        const d2 = distToSegmentSquared({ lat: finalLat, lng: finalLng }, vertices[i], vertices[i + 1]);
                        if (d2 < minDist) {
                            minDist = d2;
                            bestSegmentIndex = i;
                        }
                    }

                    // bestSegmentIndex é onde o ponto entrou.
                    // O cable1 (A até nova caixa) leva os waypoints de 0 até bestSegmentIndex
                    if (bestSegmentIndex !== -1) {
                        splitIndex = bestSegmentIndex;
                    }
                }
            } else {
                // Fallback geográfico (caso o seccionamento seja acionado pelo DetailPanel sem clique direto no mapa)
                if (originalWaypoints.length > 0) {
                    splitIndex = Math.floor(originalWaypoints.length / 2);
                    const midWp = originalWaypoints[splitIndex];
                    if (midWp && midWp.lat != null && midWp.lng != null) {
                        finalLat = midWp.lat;
                        finalLng = midWp.lng;
                    }
                }
                if ((finalLat === null || finalLng === null) && nodeA.lat != null && nodeB.lat != null && nodeA.lng != null && nodeB.lng != null) {
                    finalLat = (Number(nodeA.lat) + Number(nodeB.lat)) / 2;
                    finalLng = (Number(nodeA.lng) + Number(nodeB.lng)) / 2;
                }
            }

            // 2. Criar a Nova Caixa
            const newBoxId = `node_${Date.now()}`;
            const newBox = {
                id: newBoxId,
                type: 'CEO',
                name: 'CX Emenda (Reparo)',
                _projectId: cable._projectId,
                ...(finalLat !== null && { lat: finalLat }),
                ...(finalLng !== null && { lng: finalLng }),
                ports: 0,
                cards: [{ id: Date.now(), name: 'Bandeja Principal', portCount: Math.max(12, cable.ports) }]
            };

            // 4. Criar os dois novos cabos com a respectiva fatia de waypoints
            const cable1Waypoints = splitIndex >= 0 ? originalWaypoints.slice(0, splitIndex) : [];
            const cable2Waypoints = splitIndex >= 0 ? originalWaypoints.slice(splitIndex) : [];

            // Trecho 1: Liga NodeA -> Nova Caixa
            const cable1 = {
                ...cable,
                id: `cable_${Date.now()}_1`,
                fromNode: cable.fromNode,
                toNode: newBoxId,
                name: `${cable.name} (Trecho 1)`,
                waypoints: cable1Waypoints
            };

            // Trecho 2: Liga Nova Caixa -> NodeB
            const cable2 = {
                ...cable,
                id: `cable_${Date.now()}_2`,
                fromNode: newBoxId,
                toNode: cable.toNode,
                name: `${cable.name} (Trecho 2)`,
                waypoints: cable2Waypoints
            };

            // 5. Preparar conexões RECUPERADAS (A CORREÇÃO ESTÁ AQUI)
            const restoredConnections = existingConnections.map(conn => {
                let newConn = { ...conn, id: `restored_${Date.now()}_${Math.random().toString(36).substr(2, 9)}` };

                // Função auxiliar para descobrir se o "vizinho" está na ponta A
                const isItemAtNodeA = (targetId) => {
                    if (targetId === nodeA.id) return true; // Conexão na própria caixa

                    const item = items.find(i => i.id === targetId);
                    if (!item) return false;

                    // Caso 1: Item interno (Splitter, DIO, OLT) - Tem parentId
                    if (item.parentId === nodeA.id) return true;

                    // Caso 2: Outro Cabo (Fusão de cabo com cabo)
                    // Verifica se o OUTRO cabo toca na caixa A
                    if (item.type === 'CABLE') {
                        return item.fromNode === nodeA.id || item.toNode === nodeA.id;
                    }

                    return false;
                };

                // Lógica de Direcionamento
                if (conn.fromId === cableId) {
                    // O cabo antigo era a origem. Verificamos o destino.
                    if (isItemAtNodeA(conn.toId)) newConn.fromId = cable1.id;
                    else newConn.fromId = cable2.id;
                }
                else if (conn.toId === cableId) {
                    // O cabo antigo era o destino. Verificamos a origem.
                    if (isItemAtNodeA(conn.fromId)) newConn.toId = cable1.id;
                    else newConn.toId = cable2.id;
                }

                return newConn;
            });

            // 6. Preparar conexões CARA-A-CARA (Internas)
            let internalFusions = [];
            if (isCaraACara) {
                for (let i = 0; i < cable.ports; i++) {
                    internalFusions.push({
                        id: `fusion_auto_${Date.now()}_${i}`,
                        type: 'FUSION',
                        fromId: cable1.id, fromPort: i, fromSide: 'B',
                        toId: cable2.id, toPort: i, toSide: 'A'
                    });
                }
            }

            // 7. Salvar tudo
            await saveItem(newBox);
            await saveItem(cable1);
            await saveItem(cable2);

            const allNewConnections = [...restoredConnections, ...internalFusions];
            for (const conn of allNewConnections) await saveConnection(conn);

            await deleteItemDB(cableId);

            // 8. Atualizar Estado Local
            setItems(prev => {
                const listWithoutOld = prev.filter(i => i.id !== cableId);
                return [...listWithoutOld, newBox, cable1, cable2];
            });
            setConnections(prev => {
                const cleanList = prev.filter(c => c.fromId !== cableId && c.toId !== cableId);
                return [...cleanList, ...allNewConnections];
            });

            setDetailId(newBoxId);

            openAlert("Sucesso", isCaraACara ? "Cabo seccionado com fusões cara-a-cara!" : "Cabo seccionado.");

        } catch (error) {
            console.error(error);
            openAlert("Erro", "Falha ao seccionar cabo.");
        }
    };

    const SplitModal = ({ data, onConfirm, onCancel }) => {
        return (
            <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[80] p-4">
                <div className="bg-white dark:bg-gray-800 rounded-xl shadow-2xl w-full max-w-md p-6 border dark:border-gray-700 animate-in zoom-in-95">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="p-3 bg-orange-100 dark:bg-orange-900/30 rounded-full text-orange-600 dark:text-orange-400">
                            <Scissors size={24} className="rotate-90" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-800 dark:text-white">Seccionar Cabo</h3>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Criação de caixa de emenda/reparo</p>
                        </div>
                    </div>

                    <div className="mb-6 space-y-3">
                        <p className="text-sm text-gray-600 dark:text-gray-300">
                            Você está prestes a cortar o cabo <strong>{data.cableName}</strong>.
                            Uma nova CEO será criada no meio do trajeto e as fusões das pontas externas serão preservadas.
                        </p>
                        <div className="p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg border border-blue-100 dark:border-blue-800">
                            <p className="text-xs font-bold text-blue-700 dark:text-blue-300 mb-1">Deseja realizar fusão automática?</p>
                            <p className="text-xs text-blue-600 dark:text-blue-400">
                                O modo "Cara-a-cara" reconecta todas as fibras automaticamente dentro da nova caixa (1-com-1, 2-com-2, etc).
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                        <button
                            onClick={() => onConfirm(false)}
                            className="py-2.5 px-4 border border-gray-300 dark:border-gray-600 rounded-lg text-sm font-semibold text-gray-700 dark:text-gray-200 hover:bg-gray-50 dark:hover:bg-gray-700 transition-colors"
                        >
                            Apenas Cortar
                        </button>
                        <button
                            onClick={() => onConfirm(true)}
                            className="py-2.5 px-4 bg-green-600 hover:bg-green-700 text-white rounded-lg text-sm font-bold shadow-md transition-colors flex items-center justify-center gap-2"
                        >
                            <ArrowRightLeft size={16} />
                            Sim, Cara-a-cara
                        </button>
                    </div>
                    <button onClick={onCancel} className="w-full mt-3 py-2 text-xs text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 underline">
                        Cancelar operação
                    </button>
                </div>
            </div>
        );
    };

    const handleTraceSignal = (startItemId, startPort, startSide) => {

        // 1. Função Auxiliar: Cria o "Passo" visual para o relatório
        const createStep = (item, port, side, isClicked = false) => {
            let detail = "";

            // --- PRIORIDADE 1: NOME DEFINIDO PELO USUÁRIO ---
            // Se o usuário editou o nome desta porta/fibra, mostramos exatamente o que ele escreveu.
            if (item.portLabels && item.portLabels[port] && item.portLabels[port].trim() !== "") {
                detail = item.portLabels[port];

                // Opcional: Se for DIO e tiver label, talvez queira manter o nome do Card antes?
                // Se quiser APENAS o label do usuário, mantenha como está acima.
                // Se quiser algo como "Card 1 : NomeUsuario", me avise. Por enquanto vou deixar só o label (mais limpo).
            }
            else {
                // --- PRIORIDADE 2: NOMENCLATURA PADRÃO AUTOMÁTICA ---

                // Padrão Genérico
                detail = `Porta: ${port} (${side})`;

                if (item.type === 'CABLE') {
                    detail = `Fibra ${parseInt(port) + 1}`;
                }
                else if (item.type === 'SPLITTER') {
                    detail = (port === 0 || port === '0') ? 'Entrada (IN)' : `Saída ${port}`;
                }
                else if (item.type === 'DIO') {
                    const portStr = String(port);
                    if (portStr.startsWith('c-')) {
                        const match = portStr.match(/c-(\d+)-p-(\d+)/);
                        if (match) {
                            const cardIdx = parseInt(match[1]);
                            const portIdx = parseInt(match[2]);
                            const cardName = item.cards && item.cards[cardIdx] ? item.cards[cardIdx].name : `Card ${cardIdx + 1}`;
                            detail = `${cardName} : Porta ${portIdx + 1}`;
                        }
                    } else {
                        detail = `Porta DIO: ${parseInt(port) + 1}`;
                    }
                }
                else if (item.type === 'OLT') {
                    const portStr = String(port);

                    // Regex para Uplink (u-0, u-1, etc)
                    const matchUplink = portStr.match(/u-(\d+)/);

                    // Regex para PON (i-0-p-0)
                    const matchPon = portStr.match(/i-(\d+)-p-(\d+)/);

                    if (matchUplink) {
                        // Correção: Soma +1 para u-0 virar Uplink 1
                        const uplinkNum = parseInt(matchUplink[1]) + 1;
                        detail = `Uplink ${uplinkNum}`;
                    }
                    else if (matchPon) {
                        detail = `Interface ${matchPon[1]} : Pon ${matchPon[2]}`;
                    }
                    else {
                        detail = `Porta OLT: ${portStr}`;
                    }
                }
                else if (item.type === 'CLIENT' || item.type === 'CAMERA' || item.type === 'ROUTER') {
                    // Para clientes, não mostramos detalhe técnico se não tiver label
                    detail = null;
                }
            }

            // --- LÓGICA DE ORIGEM E DESTINO ---
            let originNodeName = '';
            let destNodeName = '';

            if (item.type === 'CABLE') {
                const nodeA = items.find(n => n.id === item.fromNode);
                const nodeB = items.find(n => n.id === item.toNode);

                if (side === 'A') {
                    originNodeName = nodeA ? nodeA.name : 'Desconhecido';
                    destNodeName = nodeB ? nodeB.name : 'Desconhecido';
                } else {
                    originNodeName = nodeB ? nodeB.name : 'Desconhecido';
                    destNodeName = nodeA ? nodeA.name : 'Desconhecido';
                }
            } else {
                let nodeName = item.name;
                if (item.parentId) {
                    const parentNode = items.find(n => n.id === item.parentId);
                    if (parentNode) nodeName = parentNode.name;
                } else if (item.type === 'POP' || item.type === 'CEO' || item.type === 'CTO') {
                    nodeName = item.name;
                }
                originNodeName = nodeName;
                destNodeName = nodeName;
            }

            return {
                id: item.id,
                deviceName: item.name,
                type: item.type,
                icon: ITEM_TYPES[item.type]?.icon || Circle,
                detail: detail,
                isClicked: isClicked,
                originNodeName: originNodeName,
                destNodeName: destNodeName
            };
        };

        // 2. Função Auxiliar: Encontra conexão
        const findConn = (itemId, port, side) => {
            return connections.find(c =>
                (c.fromId === itemId && c.fromPort === port && c.fromSide === side) ||
                (c.toId === itemId && c.toPort === port && c.toSide === side)
            );
        };

        // 3. O CÉREBRO: Segue um caminho
        const followPath = (startConn, originItemId) => {
            let path = [];
            let hasSource = false;

            let nextId = startConn.fromId === originItemId ? startConn.toId : startConn.fromId;
            let nextPort = startConn.fromId === originItemId ? startConn.toPort : startConn.fromPort;
            let nextSide = startConn.fromId === originItemId ? startConn.toSide : startConn.fromSide;

            for (let i = 0; i < 50; i++) {
                const item = items.find(x => x.id === nextId);
                if (!item) break;

                path.push(createStep(item, nextPort, nextSide));

                if (item.type === 'OLT') {
                    hasSource = true;
                    break;
                }
                if (item.type === 'CLIENT' || item.type === 'CAMERA' || item.type === 'ROUTER') {
                    break;
                }

                // Lógica de trânsito (Entrada -> Saída)
                let exitPort = null;
                let exitSide = null;

                if (item.type === 'CABLE') {
                    exitSide = nextSide === 'A' ? 'B' : 'A';
                    exitPort = nextPort;
                }
                else if (item.type === 'DIO' || item.type === 'PATCH_PANEL') {
                    exitSide = nextSide === 'FRONT' ? 'BACK' : 'FRONT';
                    exitPort = nextPort;
                }
                else if (item.type === 'SPLITTER') {
                    if (nextPort !== 0 && nextPort !== '0') {
                        exitPort = 0;
                        exitSide = 'A';
                    } else {
                        break;
                    }
                }
                else {
                    break;
                }

                const nextConn = findConn(item.id, exitPort, exitSide);
                if (nextConn) {
                    nextId = nextConn.fromId === item.id ? nextConn.toId : nextConn.fromId;
                    nextPort = nextConn.fromId === item.id ? nextConn.toPort : nextConn.fromPort;
                    nextSide = nextConn.fromId === item.id ? nextConn.toSide : nextConn.fromSide;
                } else {
                    break;
                }
            }
            return { path, hasSource };
        };

        // --- EXECUÇÃO ---
        const centerItem = items.find(i => i.id === startItemId);
        if (!centerItem) return;

        const centerStep = createStep(centerItem, startPort, startSide, true);

        let pathA = { path: [], hasSource: false };
        let pathB = { path: [], hasSource: false };

        if (centerItem.type === 'DIO' || centerItem.type === 'PATCH_PANEL') {
            const connFront = findConn(centerItem.id, startPort, 'FRONT');
            const connBack = findConn(centerItem.id, startPort, 'BACK');
            if (connFront) pathA = followPath(connFront, centerItem.id);
            if (connBack) pathB = followPath(connBack, centerItem.id);
        }
        else if (centerItem.type === 'CABLE') {
            const connA = findConn(centerItem.id, startPort, 'A');
            const connB = findConn(centerItem.id, startPort, 'B');
            if (connA) pathA = followPath(connA, centerItem.id);
            if (connB) pathB = followPath(connB, centerItem.id);
        }
        else if (centerItem.type === 'SPLITTER') {
            if (startPort !== 0 && startPort !== '0') {
                const connOut = findConn(centerItem.id, startPort, startSide);
                if (connOut) pathA = followPath(connOut, centerItem.id);
                const connIn = findConn(centerItem.id, 0, 'A');
                if (connIn) pathB = followPath(connIn, centerItem.id);
            } else {
                const connIn = findConn(centerItem.id, 0, 'A');
                if (connIn) pathA = followPath(connIn, centerItem.id);
            }
        }
        else if (centerItem.type === 'CLIENT' || centerItem.type === 'OLT') {
            const conn = findConn(centerItem.id, startPort, startSide);
            if (conn) pathA = followPath(conn, centerItem.id);
        }

        let fullPath = [];
        if (pathA.hasSource) {
            fullPath = [...pathA.path.reverse(), centerStep, ...pathB.path];
        } else if (pathB.hasSource) {
            fullPath = [...pathB.path.reverse(), centerStep, ...pathA.path];
        } else {
            fullPath = [...pathB.path.reverse(), centerStep, ...pathA.path];
        }

        setTraceModalData(fullPath);
    };

    // --- FUNÇÃO OTDR (CÁLCULO DE DISTÂNCIA FÍSICA) --- DESATIVADA POR ENQUANTO
    // const handleOTDR = (startItemId, startPort) => {
    //     const inputDist = window.prompt("Distância medida pelo OTDR (em metros):");
    //     if (!inputDist) return;

    //     let remainingDist = parseFloat(inputDist);
    //     if (isNaN(remainingDist) || remainingDist <= 0) {
    //         openAlert("Erro", "Distância inválida.");
    //         return;
    //     }

    //     // --- CORREÇÃO: Busca robusta (aceita texto ou número na porta) ---
    //     const findConn = (itemId, port, side) => {
    //         return connections.find(c =>
    //             (c.fromId === itemId && c.fromPort == port && c.fromSide === side) || // Usa == em vez de ===
    //             (c.toId === itemId && c.toPort == port && c.toSide === side)
    //         );
    //     };

    //     let currentId = startItemId;
    //     let currentPort = startPort;
    //     let currentSide = 'A';

    //     // Tenta achar a conexão de saída
    //     // 1. Tenta Lado A (Padrão para OLT/Splitter)
    //     let startConn = findConn(currentId, currentPort, 'A');

    //     // 2. Se não achou, tenta Frente (DIO)
    //     if (!startConn) startConn = findConn(currentId, currentPort, 'FRONT');

    //     // 3. Se não achou, tenta Trás (DIO)
    //     if (!startConn) startConn = findConn(currentId, currentPort, 'BACK');

    //     // 4. Se não achou, tenta Lado B (Raro, mas possível em cabos)
    //     if (!startConn) startConn = findConn(currentId, currentPort, 'B');

    //     if (!startConn) {
    //         openAlert("Sem Link", "Não foi encontrado cabo conectado nesta porta/fibra.");
    //         return;
    //     }

    //     // Define o primeiro "Pulo"
    //     let nextId = startConn.fromId === currentId ? startConn.toId : startConn.fromId;
    //     let nextPort = startConn.fromId === currentId ? startConn.toPort : startConn.fromPort;
    //     let nextSide = startConn.fromId === currentId ? startConn.toSide : startConn.fromSide;

    //     // LOOP DE NAVEGAÇÃO
    //     for (let i = 0; i < 100; i++) {
    //         const item = items.find(x => x.id === nextId);
    //         if (!item) break;

    //         // --- CASO 1: É UM CABO (CALCULAR METRAGEM) ---
    //         if (item.type === 'CABLE') {
    //             const nodeA = items.find(n => n.id === item.fromNode);
    //             const nodeB = items.find(n => n.id === item.toNode);

    //             if (nodeA && nodeB) {
    //                 // Monta geometria: [Inicio, ...waypoints, Fim]
    //                 let points = [{ lat: nodeA.lat, lng: nodeA.lng }, ...(item.waypoints || []), { lat: nodeB.lat, lng: nodeB.lng }];

    //                 // Se entramos pelo lado B, invertemos para andar na direção certa
    //                 if (nextSide === 'B') {
    //                     points = points.reverse();
    //                 }

    //                 // Percorre cada segmento do cabo
    //                 for (let j = 0; j < points.length - 1; j++) {
    //                     const p1 = points[j];
    //                     const p2 = points[j + 1];

    //                     // Haversine simplificado
    //                     const R = 6371e3;
    //                     const rad = Math.PI / 180;
    //                     const φ1 = p1.lat * rad, φ2 = p2.lat * rad;
    //                     const Δφ = (p2.lat - p1.lat) * rad, Δλ = (p2.lng - p1.lng) * rad;
    //                     const a = Math.sin(Δφ / 2) ** 2 + Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) ** 2;
    //                     const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    //                     const segmentDist = R * c;

    //                     // ACHAMOS O PONTO?
    //                     if (remainingDist <= segmentDist) {
    //                         const ratio = remainingDist / segmentDist;
    //                         const finalLat = p1.lat + (p2.lat - p1.lat) * ratio;
    //                         const finalLng = p1.lng + (p2.lng - p1.lng) * ratio;

    //                         // CENTRALIZA E MARCA
    //                         setViewMode('MAP');
    //                         setFlyToCoords({ coords: [finalLat, finalLng], id_solicitacao: Date.now() });
    //                         setDetailId(null);

    //                         // (Opcional) Poderíamos criar um marcador temporário aqui
    //                         openAlert("Localizado", `Ponto encontrado a ${inputDist}m da origem.`);
    //                         return;
    //                     }

    //                     remainingDist -= segmentDist;
    //                 }
    //             }

    //             // Se o cabo acabou e não achou, vai para o próximo item
    //             const exitSide = nextSide === 'A' ? 'B' : 'A';

    //             // Pega a conexão na saída do cabo
    //             const exitConn = findConn(item.id, nextPort, exitSide);
    //             if (exitConn) {
    //                 nextId = exitConn.fromId === item.id ? exitConn.toId : exitConn.fromId;
    //                 nextPort = exitConn.fromId === item.id ? exitConn.toPort : exitConn.fromPort;
    //                 nextSide = exitConn.fromId === item.id ? exitConn.toSide : exitConn.fromSide;
    //             } else {
    //                 openAlert("Fim de Rede", `A fibra termina neste cabo (Sobra de ${remainingDist.toFixed(1)}m).`);
    //                 return;
    //             }
    //         }

    //         // --- CASO 2: ITEM PASSIVO (FUSÃO/SPLITTER) ---
    //         else {
    //             let exitSide = null;
    //             let exitPort = null;

    //             if (item.type === 'DIO' || item.type === 'PATCH_PANEL') {
    //                 exitSide = nextSide === 'FRONT' ? 'BACK' : 'FRONT';
    //                 exitPort = nextPort;
    //             } else if (item.type === 'SPLITTER') {
    //                 if (nextPort != 0) { // Entrou na saída, sai na entrada
    //                     exitPort = 0;
    //                     exitSide = 'A';
    //                 } else {
    //                     openAlert("Splitter", "O sinal chegou na entrada do Splitter e se dividiu. Selecione a porta de saída manualmente para continuar.");
    //                     return;
    //                 }
    //             } else if (item.type === 'CEO' || item.type === 'CTO' || item.type === 'POP') {
    //                 // Se for apenas o nó (caixa), assume fusão passante se houver
    //                 // A lógica aqui depende de como você modelou a fusão interna. 
    //                 // Se a fusão liga Cabo A direto no Cabo B, o 'nextId' já teria pulado a caixa e ido pro Cabo B.
    //                 // Se caiu aqui, é porque parou na caixa.
    //                 openAlert("Caixa", `Chegou em ${item.name}. Verifique as fusões internas.`);
    //                 setDetailId(item.id); // Abre a caixa para inspeção
    //                 return;
    //             }

    //             if (exitSide) {
    //                 const conn = findConn(item.id, exitPort, exitSide);
    //                 if (conn) {
    //                     nextId = conn.fromId === item.id ? conn.toId : conn.fromId;
    //                     nextPort = conn.fromId === item.id ? conn.toPort : conn.fromPort;
    //                     nextSide = conn.fromId === item.id ? conn.toSide : conn.fromSide;
    //                 } else {
    //                     openAlert("Fim", "Fim da conexão no " + item.name);
    //                     return;
    //                 }
    //             }
    //         }
    //     }
    //     openAlert("Limite", "Distância maior que a rede desenhada.");
    // };

    // Função para buscar endereço na API e mandar pro mapa

    const handleAddressSearch = async () => {
        if (!searchTerm || searchMode !== 'ADDRESS') return;

        setIsSearchingAddr(true);

        // 1. Verifica se é coordenada (lat, lng)
        const coordRegex = /^(-?\d+(\.\d+)?),\s*(-?\d+(\.\d+)?)$/;
        const match = searchTerm.match(coordRegex);

        if (match) {
            const lat = parseFloat(match[1]);
            const lng = parseFloat(match[3]);
            setFlyToCoords({ coords: [lat, lng], id_solicitacao: Date.now() });
            setIsSearchingAddr(false);
            return;
        }

        // 2. Busca endereço no Mapbox
        try {
            const mapboxToken = import.meta.env.VITE_MAPBOX_TOKEN;
            const loc = await getUserLocation();
            const proximityParam = loc ? `&proximity=${loc.lng},${loc.lat}` : '';
            const response = await fetch(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(searchTerm)}.json?access_token=${mapboxToken}&limit=1&language=pt${proximityParam}`);
            const data = await response.json();

            if (data.features && data.features.length > 0) {
                const [lon, lat] = data.features[0].center; // Mapbox retorna [lng, lat]
                setFlyToCoords({ coords: [lat, lon], id_solicitacao: Date.now() });
            } else {
                openAlert("Não encontrado", "Endereço não localizado.");
            }
        } catch (error) {
            console.error(error);
            openAlert("Erro", "Falha ao buscar endereço.");
        } finally {
            setIsSearchingAddr(false);
        }
    };

    // Importação de KML
    const handleFileImport = (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = async (e) => {
            const text = e.target.result;
            try {
                setIsLoading(true);
                const importedItems = parseKMLImport(text);

                if (importedItems.length === 0) {
                    openAlert("Erro", "Nenhum item válido encontrado no KML.");
                    setIsLoading(false);
                    return;
                }

                // --- 1. ANALISAR DUPLICATAS ---
                const { cleanItems, conflicts } = analyzeDuplicates(importedItems, items);

                // Se houver conflitos, abre o Modal de Julgamento
                if (conflicts.length > 0) {
                    setTempCleanItems(cleanItems); // Guarda os bons
                    setDuplicatesData(conflicts);  // Mostra os ruins
                    setIsLoading(false);
                    return; // PAUSA O PROCESSO AQUI
                }

                // Se não houver conflitos, segue direto para o passo de Configuração (Cores)
                proceedToConfiguration(importedItems);

            } catch (error) {
                console.error("Erro na importação:", error);
                openAlert("Erro", "Falha ao ler o arquivo KML.");
                setIsLoading(false);
            } finally {
                if (fileInputRef.current) fileInputRef.current.value = "";
            }
        };
        reader.readAsText(file);
    };

    // Função auxiliar para ir ao próximo passo (Configurar Cores)
    const proceedToConfiguration = (finalItemsList) => {
        if (finalItemsList.length === 0) {
            openAlert("Info", "Nenhum item selecionado para importação.");
            setIsLoading(false);
            return;
        }

        const cables = finalItemsList.filter(i => i.type === 'CABLE');
        const uniqueColors = [...new Set(cables.map(c => c.color))];

        setImportModalData({
            items: finalItemsList,
            colors: uniqueColors
        });
        setIsLoading(false);
    };

    const processImportConfiguration = async ({ colorMap, textRules }) => {
        if (!importModalData) return;
        setIsLoading(true);

        const { items } = importModalData;

        // --- 2. LÓGICA DE ITENS ---
        const updatedItems = items.map(item => {
            // Resolve Fibras e Cores (Apenas para Cabos)
            if (item.type === 'CABLE') {
                let assignedFibers = 12;
                let ruleApplied = false;

                // Lógica de Regras de Texto
                if (textRules && textRules.length > 0) {
                    const itemNameUpper = (item.name || '').toUpperCase();
                    for (const rule of textRules) {
                        const keyword = rule.keyword.toUpperCase();
                        if (keyword && itemNameUpper.includes(keyword)) {
                            assignedFibers = rule.fibers;
                            ruleApplied = true;
                            break;
                        }
                    }
                }

                // Lógica de Cores
                if (!ruleApplied && colorMap) {
                    const colorKey = item.color || '#000000';
                    if (colorMap[colorKey] !== undefined) {
                        assignedFibers = colorMap[colorKey];
                    }
                }

                return { ...item, ports: parseInt(assignedFibers) };
            }

            // CORREÇÃO CRÍTICA: Se não for CABLE, retorna o item intacto em vez de undefined!
            return item;
        });

        setIsLoading(false);
        setImportModalData(null);
        setFixConnectionsData(updatedItems);
    };

    const handleDuplicatesResolved = (selectedDuplicates) => {
        // Junta os itens que eram limpos + os duplicados que o usuário escolheu forçar
        const finalBatch = [...tempCleanItems, ...selectedDuplicates];

        setDuplicatesData(null); // Fecha modal
        setTempCleanItems([]);   // Limpa temp

        proceedToConfiguration(finalBatch); // Segue o fluxo
    };

    // Passo 3: Salva tudo no banco após correções (com tela bloqueante e barra de progresso)
    const saveImportedData = async (fixes) => {
        if (!fixConnectionsData || isImportingKmlRef.current) return;
        isImportingKmlRef.current = true;

        const batchToProcess = fixConnectionsData;
        // Fecha o modal de correções imediatamente e bloqueia toda a interface com a barra de progresso
        setFixConnectionsData(null);
        setIsLoading(true);
        setIsProcessing(true);
        setProcessingProgress(5);
        setProcessingMessage('Preparando itens e conexões do KML...');

        // Identifica quais cabos o usuário marcou para excluir
        // Se alguma ponta (A ou B) estiver marcada como DELETE, deletamos o cabo inteiro
        const cablesToDelete = fixes
            .filter(f => f.nodeId === '__DELETE__')
            .map(f => f.cableId);

        // Filtra a lista, removendo os cabos excluídos (mantemos como let ou array mutável para podermos adicionar os Endpoints)
        const itemsToSave = batchToProcess.filter(item => !cablesToDelete.includes(item.id));

        // --- LÓGICA DE CRIAÇÃO DE ENDPOINTS ---
        // Conta quantos endpoints precisamos criar para gerar a nomenclatura (x/y)
        const endpointFixes = fixes.filter(f => f.nodeId === '__CREATE_ENDPOINT__');
        const totalEndpoints = endpointFixes.length;
        let endpointCounter = 1;

        // Aplica as correções nos restantes
        fixes.forEach(fix => {
            // Se for para deletar ou manter vazio, ignoramos aqui
            if (fix.nodeId === '__DELETE__' || fix.nodeId === '') return;

            const cable = itemsToSave.find(i => i.id === fix.cableId);
            if (!cable) return;

            let finalNodeId = fix.nodeId;

            // 📍 SE A INSTRUÇÃO FOR PARA CRIAR O FIM DE CABO
            if (fix.nodeId === '__CREATE_ENDPOINT__') {
                // Gera um ID único aleatório e seguro para o novo nó
                finalNodeId = `endpoint_${Date.now().toString(36)}_${Math.random().toString(36).substr(2, 5)}`;

                // Cria o "Nó Fantasma" usando o tipo OBJECT genérico
                const newEndpointNode = {
                    id: finalNodeId,
                    type: 'OBJECT',
                    iconType: 'Scissors',
                    color: '#ff0000',
                    name: `Fim de Cabo Importado (${endpointCounter}/${totalEndpoints})`,
                    lat: fix.coords.lat,
                    lng: fix.coords.lng,

                    // Garante que o nó pertença ao mesmo projeto do cabo (se aplicável no seu sistema)
                    _projectId: cable._projectId || cable.projectId || null,
                    _tempTagNames: cable._tempTagNames ? [...cable._tempTagNames] : [] // <-- Herda tag do cabo pai
                };

                // Adiciona este novo nó na lista de itens que vão subir para o banco
                itemsToSave.push(newEndpointNode);
                endpointCounter++;
            }

            // Conecta o cabo (seja ao nó existente escolhido ou ao recém-criado)
            if (fix.side === 'A') cable.fromNode = finalNodeId;
            if (fix.side === 'B') cable.toNode = finalNodeId;
        });


        // --- PROCESSAMENTO INTELIGENTE DE TAGS KML ---
        console.log("=== INICIANDO TRADUÇÃO DE TAGS DO KML ===");
        const allProjectsList = [...myProjects, ...sharedProjects];
        const getOwnerIdForProject = (projId) => {
            if (!projId) return projectOwnerId;
            const foundProj = allProjectsList.find(p => p.id === projId);
            return foundProj ? foundProj.ownerId : projectOwnerId;
        };

        const uniqueTagNames = new Set();
        itemsToSave.forEach(i => {
            if (i._tempTagNames) {
                i._tempTagNames.forEach(t => uniqueTagNames.add(t));
            }
        });

        console.log("📌 Pastas (Tags) encontradas no KML:", Array.from(uniqueTagNames));

        const targetProjectId = activeProjectId;
        const targetOwnerId = getOwnerIdForProject(targetProjectId);

        if (targetProjectId && uniqueTagNames.size > 0) {
            const tagNameToId = {};
            const tagsUpdates = {};
            let hasNewTags = false;

            uniqueTagNames.forEach(tagName => {
                const existing = Object.values(projectTags).find(t =>
                    String(t._projectId || '').trim() === String(targetProjectId).trim() &&
                    t.name === tagName
                );

                if (existing) {
                    tagNameToId[tagName] = existing.id;
                } else {
                    const newId = `tag_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
                    tagNameToId[tagName] = newId;
                    tagsUpdates[newId] = { id: newId, name: tagName };
                    hasNewTags = true;
                }
            });

            console.log("🔄 Novas tags mapeadas para o banco:", tagsUpdates);

            if (hasNewTags) {
                try {
                    const tagRef = doc(db, `artifacts/ftth-production/users/${targetOwnerId}/projects/${targetProjectId}/settings`, 'tags');
                    await setDoc(tagRef, tagsUpdates, { merge: true });
                    console.log("✅ Banco de dados atualizado com as novas tags do KML!");
                } catch (tagErr) {
                    console.error("❌ Erro grave ao salvar tags no banco:", tagErr);
                }
            }

            // Repassa o ID para os itens
            itemsToSave.forEach(item => {
                if (item._tempTagNames && item._tempTagNames.length > 0) {
                    item.tags = item._tempTagNames.map(tName => tagNameToId[tName]).filter(Boolean);
                }
            });
        } else {
            console.warn("⚠️ Nenhuma tag extraída do KML ou você importou sem um Projeto Ativo.");
        }

        // Faxina da memória temporária
        itemsToSave.forEach(item => {
            delete item._tempTagNames;
        });
        console.log("=== FIM DA TRADUÇÃO DE TAGS ===");
        // ------------------------------------------------


        try {
            const totalItems = itemsToSave.length;
            setProcessingProgress(12);
            setProcessingMessage(`Salvando 0 de ${totalItems} itens...`);

            let count = 0;
            for (const item of itemsToSave) {
                delete item._startCoords;
                delete item._endCoords;

                await saveItem(item);
                count++;
                const pct = totalItems > 0 ? Math.min(100, 12 + Math.round((count / totalItems) * 88)) : 100;
                setProcessingProgress(pct);
                setProcessingMessage(`Importando itens (${count} de ${totalItems})...`);
            }

            const deletedCount = cablesToDelete.length > 0 ? [...new Set(cablesToDelete)].length : 0;

            let msg = `Sucesso! ${count} itens salvos.`;
            if (deletedCount > 0) msg += ` (${deletedCount} cabos ignorados).`;
            if (totalEndpoints > 0) msg += ` Foram criados ${totalEndpoints} nós de "Fim de Cabo".`;

            setProcessingProgress(100);
            setProcessingMessage('Importação concluída!');

            setTimeout(() => {
                setIsProcessing(false);
                setProcessingMessage('');
                setProcessingProgress(null);
                setIsLoading(false);
                isImportingKmlRef.current = false;
                openAlert("Importação Concluída", msg);
            }, 250);

        } catch (error) {
            console.error(error);
            setIsProcessing(false);
            setProcessingMessage('');
            setProcessingProgress(null);
            setIsLoading(false);
            isImportingKmlRef.current = false;
            openAlert("Erro", "Falha ao salvar itens.");
        }
    };

    // EFEITO: Monitora se existe um foco pendente E se os itens chegaram (TRABALHA EM CONJUNTO COM handleFocusProject)
    useEffect(() => {
        // Se não tem nada pendente, não faz nada
        if (!pendingFocusProjectId) return;

        // Filtra os itens do projeto que estamos esperando
        const projectItems = items.filter(i => i._projectId === pendingFocusProjectId);

        // Se ainda não tem itens, SAI e espera a próxima atualização do 'items'
        // (O useEffect rodará de novo automaticamente quando o Firebase entregar os dados)
        if (projectItems.length === 0) {
            // Pequena segurança: Se o projeto estiver visível há muito tempo e não tiver itens, 
            // pode ser que ele esteja realmente vazio. 
            // Mas para simplificar, vamos assumir que estamos esperando o load.
            return;
        }

        // --- SE CHEGAMOS AQUI, OS ITENS EXISTEM! VAMOS FOCAR NO MAPA. ---
        let totalLat = 0, totalLng = 0, count = 0;
        projectItems.forEach(i => {
            // 1. Verifica se tem coordenadas básicas
            if (!i.lat || !i.lng) return;

            // 2. Considera APENAS itens da categoria 'NODE'
            // (Ignora Cabos, Splitters, DIOs, Clientes ou qualquer coisa que não seja estrutural)
            if (ITEM_TYPES[i.type]?.category !== 'NODE') return;

            const lat = parseFloat(i.lat);
            const lng = parseFloat(i.lng);

            // 3. Filtro extra de segurança para "Null Island" (0,0)
            if (Math.abs(lat) < 0.1 && Math.abs(lng) < 0.1) return;

            totalLat += lat;
            totalLng += lng;
            count++;
        });

        if (count > 0) {
            setFlyToCoords({ coords: [totalLat / count, totalLng / count], id_solicitacao: Date.now() });
        } else {
            openAlert("Sem GPS", "Itens deste projeto não possuem coordenadas.");
        }

        // IMPORTANTE: Limpa a pendência para não ficar focando toda vez que você criar um item novo
        setPendingFocusProjectId(null);

    }, [items, pendingFocusProjectId]); // Roda sempre que 'items' atualiza ou mudamos o foco
    // Função para focar em um projeto específico
    const handleFocusProject = (projectId) => {
        // 1. Fecha o gerenciador
        setIsProjectManagerOpen(false);

        // 2. Garante que o projeto esteja visível
        if (!visibleProjectIds.includes(projectId)) {
            setVisibleProjectIds(prev => [...prev, projectId]);
        }

        // 3. Define como projeto Ativo (Caneta)
        // const project = [...myProjects, ...sharedProjects].find(p => p.id === projectId);
        // if (project) setActiveProjectId(projectId);

        // 4. Define este projeto como "Pendente de Foco"
        // Isso vai ativar o useEffect abaixo
        setPendingFocusProjectId(projectId);

        // Se já tivermos itens carregados, mostramos um loading spinner global opcional
        // ou apenas deixamos o usuário ver a tela atualizar.
        if (!items.some(i => i._projectId === projectId)) {
            // Opcional: Feedback visual rápido
            // setProcessingMessage("Carregando itens do projeto...");
            // setIsProcessing(true);
        }
    };

    // Safety watchdog para a tela de carregamento pós-login: garante que nunca trave
    useEffect(() => {
        if (!user || !isLoading) return;
        const timer = setTimeout(() => {
            setIsLoading(false);
        }, 6000);
        return () => clearTimeout(timer);
    }, [user, isLoading]);

    // Sincroniza o drawer lateral direito (Cabo, Poste, Objeto, Área, POP, CTO, CEO e Torre) com abertura da direita para a esquerda
    const detailedItem = detailId ? items.find((i) => i.id === detailId) : null;
    const isFixedWidthDrawerOpen = Boolean(
        detailedItem && !detailedItem._readOnly && ['CABLE', 'POST', 'OBJECT', 'AREA'].includes(detailedItem.type)
    );
    const isNodeDrawerOpen = Boolean(
        detailedItem && !detailedItem._readOnly && !['CABLE', 'POST', 'OBJECT', 'AREA'].includes(detailedItem.type)
    );
    const isRightDrawerOpen = isFixedWidthDrawerOpen || isNodeDrawerOpen;

    useEffect(() => {
        if (isRightDrawerOpen && detailedItem?.id) {
            setRightDrawerId(detailedItem.id);
            // Cabos, Postes, Objetos e Áreas nunca ficam maximizados (sempre fixos à direita)
            if (['CABLE', 'POST', 'OBJECT', 'AREA'].includes(detailedItem.type)) {
                setIsNodePanelMaximized(false);
            }
            return;
        }
        if (!rightDrawerId) return;
        const timer = setTimeout(() => {
            setRightDrawerId(null);
            setIsNodePanelMaximized(false);
        }, 300);
        return () => clearTimeout(timer);
    }, [isRightDrawerOpen, detailedItem?.id, detailedItem?.type, rightDrawerId]);

    const detailCloseGuardRef = useRef(null);
    const reopenExplorerOnDetailCloseRef = useRef({ reopen: false, wasMaximized: false });

    const restoreExplorerIfNeeded = () => {
        if (reopenExplorerOnDetailCloseRef.current.reopen) {
            const { wasMaximized } = reopenExplorerOnDetailCloseRef.current;
            reopenExplorerOnDetailCloseRef.current = { reopen: false, wasMaximized: false };
            setIsFilterPanelOpen(true);
            setIsExplorerMaximized(wasMaximized);
        }
    };

    const requestDetailTransition = (nextId, onDone) => {
        const proceed = () => {
            setDetailId(nextId);
            if (!nextId) {
                setPendingConn(null);
                if (!onDone) {
                    restoreExplorerIfNeeded();
                } else {
                    reopenExplorerOnDetailCloseRef.current = { reopen: false, wasMaximized: false };
                }
            }
            if (nextId) {
                if (isFilterPanelOpen) {
                    reopenExplorerOnDetailCloseRef.current = { reopen: true, wasMaximized: isExplorerMaximized };
                    setIsFilterPanelOpen(false);
                    setIsExplorerMaximized(false);
                }
            }
            if (onDone) onDone();
        };
        if (detailId && detailId !== nextId && detailCloseGuardRef.current) {
            detailCloseGuardRef.current(proceed);
        } else {
            proceed();
        }
    };

    const closeExplorerPanel = () => {
        setIsFilterPanelOpen(false);
        setIsExplorerMaximized(false);
    };

    const toggleExplorerPanel = () => {
        if (isFilterPanelOpen) {
            closeExplorerPanel();
            return;
        }
        if (detailId) {
            requestDetailTransition(null, () => setIsFilterPanelOpen(true));
        } else {
            setIsFilterPanelOpen(true);
        }
    };

    const isAnyRightDockedOpen =
        (isRightDrawerOpen && !isNodePanelMaximized) ||
        (isFilterPanelOpen && !isExplorerMaximized);

    // Botão Voltar nativo (smartphone/PC) fecha drawers e painéis na ordem LIFO (com guarda de alterações não salvas)
    useBackHandler(isProjectManagerOpen, () => setIsProjectManagerOpen(false));
    useBackHandler(isFilterPanelOpen, () => {
        if (isExplorerMaximized) {
            setIsExplorerMaximized(false);
        } else {
            closeExplorerPanel();
        }
    });
    useBackHandler(isRightDrawerOpen, () => requestDetailTransition(null));

    // Fecha o painel de nó maximizado ou o Explorador ao pressionar ESC (quando não houver sub-modal aberto na frente)
    useEffect(() => {
        if (!(isNodeDrawerOpen && isNodePanelMaximized) && !isFilterPanelOpen) return;
        const handleEsc = (e) => {
            if (hasOpenModals()) return;
            if (e.key === 'Escape') {
                if (isNodeDrawerOpen && isNodePanelMaximized) {
                    setIsNodePanelMaximized(false);
                } else if (isFilterPanelOpen) {
                    if (isExplorerMaximized) {
                        setIsExplorerMaximized(false);
                    } else {
                        closeExplorerPanel();
                    }
                }
            }
        };
        window.addEventListener('keydown', handleEsc);
        return () => window.removeEventListener('keydown', handleEsc);
    }, [isNodeDrawerOpen, isNodePanelMaximized, isFilterPanelOpen, isExplorerMaximized]);

    // --- 1. TELA DE BOOT INICIAL (ESTILO INSTAGRAM — MODO ESCURO FIXO) ---
    if (authLoading || !splashMinTimeElapsed) {
        return <InitialSplashScreen />;
    }

    // --- 2. TELA DE AUTENTICAÇÃO (SEM CARREGAR PROJETOS OU DADOS DO USUÁRIO) ---
    if (!user) {
        return (
            <AuthScreen
                unverifiedUser={unverifiedUser}
                onEmailVerified={(verifiedUser) => {
                    setUnverifiedUser(null);
                    setLoadingProgress({ stage: 'Carregando seus projetos...', progress: 15, projectName: '' });
                    setIsLoading(true);
                    setIsProjectsMetadataLoading(true);
                    restoreRecentProjectSelection();
                    setUser(verifiedUser);
                    syncUserProfile(verifiedUser);
                }}
            />
        );
    }

    // --- 3. TELA DE CARREGAMENTO PÓS-LOGIN (BANDEJA.SVG + BARRA DE PROGRESSO) ---
    if (isLoading) {
        return (
            <LoadScreen
                stage={loadingProgress.stage}
                progress={loadingProgress.progress}
                projectName={loadingProgress.projectName}
            />
        );
    }

    // --- LÓGICA DE TRADUÇÃO DO DOCK PARA O APP ---
    const handleDockChange = (toolId) => {
        // 1. Ferramentas de Seleção
        if (toolId === 'SELECT') {
            setInteractionMode('SELECT');
        }
        else if (toolId === 'MEASURE') {
            setInteractionMode('MEASURE');
        }
        // 2. Ferramentas de Desenho
        else if (toolId === 'ADD_POP') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('POP');
        }
        else if (toolId === 'ADD_CEO') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('CEO');
        }
        else if (toolId === 'ADD_CTO') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('CTO');
        }
        else if (toolId === 'ADD_CABLE') {
            setInteractionMode('DRAW_CABLE');
        }
        else if (toolId === 'ADD_TOWER') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('TOWER');
        }
        else if (toolId === 'ADD_POST') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('POST');
        }
        else if (toolId === 'ADD_OBJECT') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_NODE');
            setNodeTypeToAdd('OBJECT');
        }
        // Áreas
        else if (toolId === 'ADD_AREA') {
            if (!activeProjectGuard()) return;
            setInteractionMode('ADD_AREA');
        }
        // 3. Clientes
        else if (toolId === 'ADD_CLIENT') {
            setInteractionMode('ADD_CLIENT');
        }
    };

    // Helper para saber qual botão deixar ativo visualmente no Dock
    const getActiveDockTool = () => {
        if (interactionMode === 'SELECT') return 'SELECT';
        if (interactionMode === 'MEASURE') return 'MEASURE';
        if (interactionMode === 'DRAW_CABLE') return 'ADD_CABLE';
        if (interactionMode === 'ADD_CLIENT') return 'ADD_CLIENT';
        if (interactionMode === 'ADD_AREA') return 'ADD_AREA';
        if (interactionMode === 'ADD_NODE') {
            if (nodeTypeToAdd === 'POP') return 'ADD_POP';
            if (nodeTypeToAdd === 'CEO') return 'ADD_CEO';
            if (nodeTypeToAdd === 'CTO') return 'ADD_CTO';
            if (nodeTypeToAdd === 'TOWER') return 'ADD_TOWER';
            if (nodeTypeToAdd === 'POST') return 'ADD_POST';
            if (nodeTypeToAdd === 'OBJECT') return 'ADD_OBJECT';
        }
        return null;
    };

    return ( //const app
        <div className={`h-[100dvh] w-screen flex flex-row overflow-hidden ${isDarkMode ? 'dark bg-black text-white' : 'bg-white text-black'}`}>
            <InstallPwaPopup />

            <ProjectManagerModal
                isOpen={isProjectManagerOpen}
                isLoadingProjects={isProjectsMetadataLoading}
                myProjects={myProjects}
                sharedProjects={sharedProjects}
                pendingInvites={pendingInvites}
                outgoingInvites={outgoingInvites}
                onRevokeShare={handleRevokeShare}
                onBulkRevokeShare={handleBulkRevokeShare}
                onUpdateSharePermission={handleUpdateSharePermission}
                activeProjectId={activeProjectId}
                visibleProjectIds={visibleProjectIds}
                currentUserEmail={user.email}
                onCreateProject={handleCreateProject}
                onDeleteProject={handleDeleteProject}
                onRenameProject={handleRenameProject}
                onToggleVisibility={handleToggleProjectVisibility}
                onSetActive={handleSetActiveProject}
                onShareProject={handleShareProject}
                onBulkShare={handleBulkShare}
                onBulkTransfer={handleBulkTransfer}
                onBulkDelete={handleBulkDeleteProject}
                onBulkToggleVisibility={handleBulkToggleProjectVisibility}
                onRespondInvite={handleRespondInvite}
                incomingTransfers={incomingTransfers}
                onFocusProject={handleFocusProject}
                onAlertRequest={openAlert}
                onConfirmRequest={openConfirm}
                onClose={() => setIsProjectManagerOpen(false)}
                isDarkMode={isDarkMode}
                onOpenProjectTags={(project) => {
                    if (!project || isProjectReadOnly(project.id)) return;
                    setTagManagementProject(project);
                }}
            />

            {/* --- SUB-MODAL DE GERENCIAMENTO DE TAGS POR PROJETO --- */}
            {tagManagementProject !== null && (
                <ModalPortal isOpen={true} onClose={() => setTagManagementProject(null)}>
                    <ProjectTagsModal
                        isOpen={true}
                        onClose={() => setTagManagementProject(null)}
                        project={tagManagementProject}
                        projectTags={projectTags}
                        onSaveTag={handleSaveSingleProjectTag}
                        onDeleteTag={handleDeleteProjectTag}
                    />
                </ModalPortal>
            )}

            {/* 1. ÁREA PRINCIPAL (MAPA) - Ocupa toda a tela (z-0) */}
            <div className="flex-1 relative flex flex-col overflow-hidden">

                {/* Renderização do Mapa */}
                <div className="flex-1 relative z-0 overflow-hidden bg-[#e5e5e5] dark:bg-[#121212]">
                    <div className={`w-full h-full relative overflow-hidden ${isDarkMode ? 'bg-slate-900' : 'bg-gray-200'}`}>
                        <FiberMap
                            items={visibleItems}
                            allItems={items}
                            activeProjectId={activeProjectId}
                            onAlertRequest={openAlert}
                            saveItem={saveItem}
                            isDarkMode={isDarkMode}
                            connections={visibleConnections}
                            signalNames={signalNames}

                            previewAreaConfig={previewAreaConfig}
                            interactionMode={interactionMode}
                            onMapClick={handleMapBgClick}
                            onNodeClick={handleMapNodeClick}
                            isPickingMode={interactionMode === 'DRAW_CABLE' || clientWizard.step === 'PICK_CTO'}
                            flyToCoords={flyToCoords}
                            onClearSearch={() => setFlyToCoords(null)}
                            searchTerm={searchTerm}
                            searchMode={searchMode}
                            onEdit={renameItem}
                            onDelete={deleteItem}
                            onOpen={(id, coords) => {
                                // GUARD: Bloqueia abertura do detail panel para itens restritos
                                const targetItem = items.find(i => i.id === id);
                                if (targetItem?._readOnly) return;
                                requestDetailTransition(id);
                                if (coords && coords.lat != null) {
                                    setLastCableClickCoords(coords);
                                }
                            }}
                            onSplit={(id, coords) => {
                                if (coords && coords.lat != null) {
                                    setLastCableClickCoords(coords);
                                }
                                splitCable(id);
                            }}
                            cableStartNodeId={cableStartNode?.id}
                            onLocationFound={(latlng) => setUserLocation({ lat: latlng.lat, lng: latlng.lng })}
                            onAreaDrawComplete={(positions) => {
                                if (!activeProjectGuard()) return;
                                setAreaModalConfig({
                                    positions,
                                    defaultName: `Área ${items.filter(i => i.type === 'AREA').length + 1}`
                                });
                                setInteractionMode('SELECT');
                            }}
                            isLeftPanelOpen={isProjectManagerOpen}
                            isRightPanelOpen={isAnyRightDockedOpen}

                        />
                    </div>
                </div>

                {/* CAMADA DE CONTROLES FLUTUANTES (Empurrada pela esquerda com Projetos e pela direita com o Drawer Direito no desktop) */}
                <div
                    className={`absolute inset-y-0 z-[40] pointer-events-none transition-[left,right] duration-300 ease-in-out ${
                        isProjectManagerOpen ? 'left-0 md:left-[23rem]' : 'left-0'
                    } ${
                        isAnyRightDockedOpen ? 'right-0 md:right-[24rem]' : 'right-0'
                    }`}
                >

                {/* 2. BARRA DE BUSCA */}
                <div className="absolute top-2 left-4 md:left-6 z-[40] w-[calc(100%-2rem)] md:w-[calc(100%-3rem)] max-w-[500px] flex flex-col items-start pointer-events-none">
                    <div className="w-full flex items-center justify-between gap-5 px-1 py-1 bg-white/40 dark:bg-black/60 border border-white/60 dark:border-black/60 backdrop-blur-xl rounded-full shadow-2xl transition-all relative z-20 pointer-events-auto">

                        {/* Switch de Troca de Modo (Item vs Endereço) */}
                        <div
                            onClick={(e) => {
                                e.stopPropagation();
                                setSearchMode(prev => prev === 'ITEMS' ? 'ADDRESS' : 'ITEMS');
                                setSuggestions([]);
                            }}
                            className="flex items-center bg-gray-100 dark:bg-gray-800 rounded-full p-0.5 cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-600 transition-all shrink-0"
                            title={searchMode === 'ITEMS' ? "Mudar para Busca de Endereço" : "Mudar para Filtro de Itens"}
                        >
                            <div className={`flex items-center justify-center w-10 h-10 rounded-full transition-all duration-300 ${searchMode === 'ITEMS' ? 'bg-blue-600 shadow-md text-white' : 'text-gray-400'}`}>
                                <Search size={20} />
                            </div>
                            <div className={`flex items-center justify-center w-10 h-10 rounded-full transition-all duration-300 ${searchMode === 'ADDRESS' ? 'bg-blue-600 shadow-md text-white' : 'text-gray-400'}`}>
                                <MapPin size={20} />
                            </div>
                        </div>

                        {/* Input Otimizado (Debounced) */}
                        <DebouncedInput
                            className="ml-2 bg-transparent outline-none text-base w-full text-black dark:text-white placeholder-black dark:placeholder-white"
                            placeholder={searchMode === 'ADDRESS' ? "Pesquisar endereço/coordenadas" : "Pesquisar itens"}
                            value={searchTerm}

                            /* 1. MUDANÇA NO ONCHANGE: Recebe o valor direto (val) em vez do evento */
                            onChange={(val) => {
                                setSearchTerm(val);
                                if (val === '') setShowSuggestions(false);
                            }}

                            onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                            onFocus={() => { if (suggestions.length > 0) setShowSuggestions(true); }}

                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();

                                    // Pega o texto ATUAL do input (mesmo que o searchTerm ainda não tenha atualizado)
                                    const currentText = e.target.value;

                                    // 1. Tenta pegar a primeira sugestão visível
                                    let target = suggestions.length > 0 ? suggestions[0] : null;

                                    // 2. Se não tem sugestão, busca pelo texto exato que está no input agora
                                    if (!target && searchMode === 'ITEMS' && currentText) {
                                        const found = visibleItems.find(i => i.name.toLowerCase().includes(currentText.toLowerCase()));
                                        if (found) {
                                            target = { type: 'ITEM', data: found, display_name: found.name };
                                        }
                                    }

                                    // 3. Ação Final
                                    if (target) {
                                        handleSelectSuggestion(target);
                                        setSearchTerm('');
                                        setShowSuggestions(false);
                                    } else if (searchMode === 'ADDRESS') {
                                        handleAddressSearch();
                                    }
                                }
                            }}
                        />

                        {/* Botão de Perfil (Sempre Visível) */}
                        <button
                            onClick={() => setIsProfileOpen(true)}
                            className="mr-1 p-0.5 bg-blue-600 hover:bg-blue-700 text-white rounded-full transition-colors shadow-sm flex items-center justify-center shrink-0 w-10 h-10 overflow-hidden"
                            title="Meu Perfil"
                        >
                            {user?.photoURL ? (
                                <img src={user.photoURL} alt="Perfil" className="w-full h-full rounded-full object-cover" />
                            ) : (
                                <User size={20} />
                            )}
                        </button>
                    </div>

                    {/* Lista de Sugestões de Busca (Dropdown) */}
                    {showSuggestions && suggestions.length > 0 && (
                        <div className="w-full bg-white/40 dark:bg-black/60 backdrop-blur-sm rounded-2xl shadow-2xl border border-white/60 dark:border-black/60 overflow-hidden mt-2 z-10 animate-in fade-in slide-in-from-top-2 max-h-60 overflow-y-auto pointer-events-auto">

                            {/* OTIMIZAÇÃO 1: Preparamos um "Dicionário" de projetos antes do loop.
                           Isso é muuuito mais rápido do que procurar com .find() item por item.
                        */}
                            {(() => {
                                // Cria um objeto rápido: { 'id_projeto': 'Nome do Projeto' }
                                const projectMap = {};
                                [...myProjects, ...sharedProjects].forEach(p => {
                                    projectMap[p.id] = p.name;
                                });

                                // OTIMIZAÇÃO 2: .slice(0, 50) 
                                // Garante que só renderizamos no máximo 50 itens para não travar a tela
                                return suggestions.slice(0, 50).map((item, index) => {

                                    const IconComponent = item.type === 'ADDRESS' ? MapPin : (ITEM_TYPES[item.data?.type]?.icon || Box);
                                    const iconColor = item.type === 'ADDRESS' ? "text-blue-500" : "text-orange-500";

                                    // Busca instantânea no mapa que criamos acima
                                    const projectName = (item.type === 'ITEM' && item.data?._projectId)
                                        ? projectMap[item.data._projectId]
                                        : null;

                                    return (
                                        <div
                                            key={index}
                                            onClick={() => {
                                                handleSelectSuggestion(item);
                                                setSearchTerm('');
                                                setShowSuggestions(false);
                                            }}
                                            className="px-4 py-2 text-xs border-b border-gray-300 dark:border-gray-700 last:border-0 hover:bg-blue-50 dark:hover:bg-gray-700 cursor-pointer text-black dark:text-white flex items-center gap-2"
                                        >
                                            <IconComponent size={12} className={`shrink-0 ${iconColor}`} />

                                            {projectName && (
                                                <span className="shrink-0 bg-gray-200 dark:bg-gray-600 text-black dark:text-white text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider">
                                                    {projectName}
                                                </span>
                                            )}

                                            <span className="line-clamp-1 font-medium">{item.display_name}</span>
                                        </div>
                                    );
                                });
                            })()}
                        </div>
                    )}
                </div>

                {/* 3. INDICADOR DE SINCRONIZAÇÃO EM SEGUNDO PLANO (Centralizado na área do mapa, abaixo da barra de busca) */}
                {bgSyncStatus.isSyncing && (
                    <div className="absolute top-16 left-1/2 -translate-x-1/2 z-[45] pointer-events-none">
                        <div className="pointer-events-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium shadow-lg backdrop-blur-md border animate-in fade-in slide-in-from-top-2 transition-all duration-300
                            bg-white/85 text-gray-800 border-gray-200/90 shadow-black/5
                            dark:bg-black/80 dark:text-gray-100 dark:border-white/20 dark:shadow-black/40"
                        >
                            {bgSyncStatus.isCompleted ? (
                                <>
                                    <Check size={14} className="text-emerald-500 dark:text-emerald-400 shrink-0" />
                                    <span className="text-emerald-700 dark:text-emerald-300 font-semibold">
                                        Topologia sincronizada
                                    </span>
                                </>
                            ) : (
                                <>
                                    <RefreshCw size={14} className="text-blue-600 dark:text-blue-400 animate-spin shrink-0" />
                                    <span className="text-gray-700 dark:text-gray-200">
                                        Sincronizando rede completa ({bgSyncStatus.loadedCount}/{bgSyncStatus.totalCount})
                                    </span>
                                </>
                            )}
                        </div>
                    </div>
                )}

                {/* 4. DOCK (Substitui a Sidebar) */}
                {userRole !== 'ATIVACAO' && (
                    <Dock
                        activeTool={getActiveDockTool()}
                        setActiveTool={handleDockChange}
                        isDarkMode={isDarkMode}
                        setIsDarkMode={setIsDarkMode}
                        onOpenSettings={() => setIsSettingsOpen(true)}
                        onNewClient={() => setInteractionMode('ADD_CLIENT')}
                        toggleFilterPanel={toggleExplorerPanel}
                        onManageProjects={() => setIsProjectManagerOpen(prev => !prev)}
                        isProjectManagerOpen={isProjectManagerOpen}
                        pendingNotificationsCount={pendingInvites.length + incomingTransfers.length}
                        isTagFilterOpen={isFilterPanelOpen}
                        toggleTagFilter={toggleExplorerPanel}
                        activeFilterCount={selectedFilterTags.length + selectedFilterTypes.length + hiddenItemIds.size}
                    />
                )}

                </div>

                {/* --- EXPLORADOR & FILTROS DO MAPA (Painel Lateral Direito no Desktop / Bottom Sheet no Mobile) --- */}
                <MapExplorerPanel
                    isOpen={isFilterPanelOpen}
                    onClose={closeExplorerPanel}
                    isMaximized={isExplorerMaximized}
                    onToggleMaximize={setIsExplorerMaximized}
                    mapItems={visibleProjectMapItems}
                    projectTags={visibleProjectTags}
                    selectedFilterTypes={selectedFilterTypes}
                    setSelectedFilterTypes={setSelectedFilterTypes}
                    selectedFilterTags={selectedFilterTags}
                    setSelectedFilterTags={setSelectedFilterTags}
                    hiddenItemIds={hiddenItemIds}
                    onToggleItemVisibility={toggleItemVisibility}
                    onSetManyItemsVisibility={setManyItemsVisibility}
                    onClearHiddenItems={clearHiddenItems}
                    getItemFocusCoords={getItemFocusCoords}
                    onFlyToItem={handleFlyToMapItem}
                    onOpenDetails={(id) => {
                        const targetItem = items.find(i => i.id === id);
                        if (targetItem?._readOnly) return;
                        requestDetailTransition(id);
                    }}
                    onEditItem={renameItem}
                    onDeleteItem={deleteItem}
                    onExportKML={myProjects.length > 0 ? () => {
                        setKmlExportInitialMode('VISIBLE');
                        setIsKMLExportModalOpen(true);
                    } : undefined}
                />

                {/* 5. SETTINGS MODAL (Novo Centralizador) */}
                {isSettingsOpen && (
                    <ModalPortal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)}>
                        <SettingsModal
                            isOpen={isSettingsOpen}
                            onClose={() => setIsSettingsOpen(false)}
                            onExportKML={() => {
                                setKmlExportInitialMode(null);
                                setIsKMLExportModalOpen(true);
                            }}
                            onImportKML={() => {
                                if (!activeProjectGuard()) {
                                    setIsSettingsOpen(false);
                                    return;
                                }
                                setIsSettingsOpen(false);
                                fileInputRef.current.click();
                            }}
                            onBackup={() => {
                                setIsBackupModalOpen(true);
                            }}
                            onRestore={() => {
                                backupInputRef.current.click();
                            }}
                            onOpenNodeColors={() => { setNodeColorsModalOpen(true); }}
                            onOpenCableColors={() => { setStandardsModalOpen(true); }}
                            onOpenReport={() => { setReportOpen(true); }}
                            onManageProjects={() => { setIsProjectManagerOpen(true); }}
                        />
                    </ModalPortal>
                )}

                {/* Painel Lateral Direito unificado (Cabos, POP, CTO, CEO e Torre):
                    - Abre da direita para a esquerda em todas as telas
                    - Em POP/CTO/CEO/Torre no desktop, exibe alça lateral esquerda para maximizar/restaurar lateralmente */}
                <div
                    data-map-inset={isRightDrawerOpen && !isNodePanelMaximized ? 'right' : undefined}
                    className={cn(
                        DS.drawer.right,
                        isNodeDrawerOpen && isNodePanelMaximized ? DS.drawer.rightMaximized : DS.drawer.rightDocked,
                        isRightDrawerOpen ? DS.drawer.rightOpen : DS.drawer.rightClosed
                    )}
                >
                    {/* Alça centralizada verticalmente na borda esquerda (apenas desktop + POP/CTO/CEO/Torre) */}
                    {isNodeDrawerOpen && (
                        <button
                            type="button"
                            onClick={() => setIsNodePanelMaximized((prev) => !prev)}
                            className={cn(
                                DS.drawer.expandHandle,
                                isNodePanelMaximized ? 'left-1.5' : '-left-3.5'
                            )}
                            title={isNodePanelMaximized ? 'Restaurar painel lateral' : 'Maximizar painel'}
                            aria-label={isNodePanelMaximized ? 'Restaurar painel lateral' : 'Maximizar painel'}
                        >
                            {isNodePanelMaximized ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                        </button>
                    )}

                    <div className="flex-1 flex flex-col w-full h-full overflow-hidden">
                        {rightDrawerId && (
                            <DetailPanel
                                itemId={rightDrawerId}
                                isMaximized={isNodePanelMaximized}
                                closeGuardRef={detailCloseGuardRef}
                                items={items}
                                connections={connections}
                                portLabels={portLabels}
                                signalNames={signalNames}
                                setConnections={setConnections}
                                setItems={setItems}
                                close={() => {
                                    setDetailId(null);
                                    setPendingConn(null);
                                    restoreExplorerIfNeeded();
                                }}
                                openAddModal={setModalConfig}
                                onEditRequest={renameItem}
                                onGenericEditRequest={openEditModal}
                                onConfirmRequest={openConfirm}
                                onAlertRequest={openAlert}
                                saveConnection={saveConnection}
                                deleteConnectionDB={deleteConnectionDB}
                                updateLabelDB={updateLabelDB}
                                updateSignalDB={updateSignalDB}
                                saveItem={saveItem}
                                deleteItemDB={deleteItemDB}
                                pendingConn={pendingConn}
                                setPendingConn={setPendingConn}
                                onInfoRequest={openInfoModal}
                                onDelete={(id) => deleteItem(id)}
                                onOpenPhotos={(item) => setPhotoModalData(item)}
                                onAddSlotRequest={(item, type, onCustomSave) => { const nextIndex = type === 'OLT' ? (item.interfaces?.length || 0) : (item.cards?.length || 0); setSlotModalConfig({ item, type, nextIndex, onCustomSave }); }}
                                onSplitCable={splitCable}
                                onTraceRequest={handleTraceSignal}
                                onOpenNotes={(item) => setNotesModalConfig({ itemId: item.id, title: `Nota: ${item.name}`, initialNotes: item.notes, onSave: (newText) => { saveItem({ ...item, notes: newText }); setNotesModalConfig(null); }, onClose: () => setNotesModalConfig(null) })}
                            />
                        )}
                    </div>
                </div>

                {/* Guard para itens de projetos restritos */}
                {detailId && detailedItem?._readOnly && (() => {
                    setDetailId(null);
                    return null;
                })()}

                {/* 6. MODAIS EXISTENTES E INPUTS INVISÍVEIS */}

                {/* Inputs de Arquivo */}
                <input type="file" ref={backupInputRef} style={{ display: 'none' }} onChange={handleRestore} accept=".ftth,.json" />
                <input type="file" accept=".kml,.xml" ref={fileInputRef} style={{ display: 'none' }} onChange={handleFileImport} />

                {/* TELA DE CARREGAMENTO GLOBAL BLOQUEANTE (Restauração .zip, Importação KML, Exportação) */}
                {isProcessing && (
                    <div
                        className="fixed inset-0 z-[99999] bg-[var(--ds-surface-overlay)] backdrop-blur-md flex items-center justify-center p-6 pointer-events-auto select-none"
                        onClick={(e) => e.stopPropagation()}
                        role="status"
                        aria-live="polite"
                        aria-busy="true"
                    >
                        <div className={cn(DS.modal.container, 'max-w-sm text-center animate-in zoom-in-95 duration-200')}>
                            <div className={DS.card.accentBar} />
                            <div className="p-6 sm:p-7 flex flex-col items-center">
                                <div className="mb-4 flex items-center justify-center">
                                    <LoadingFiber size={110} />
                                </div>
                                <h3 className={cn(DS.text.brandTitle, 'text-lg sm:text-xl')}>
                                    Processando
                                </h3>
                                <p className={cn(DS.text.muted, 'mt-2 min-h-[1.25rem]')}>
                                    {processingMessage || 'Aguarde, concluindo operação...'}
                                </p>

                                {processingProgress !== null && (
                                    <div className="w-full mt-4">
                                        <div className="w-full h-2 bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-[var(--ds-brand-primary)] rounded-full transition-all duration-200 ease-out"
                                                style={{ width: `${Math.max(4, Math.min(100, processingProgress))}%` }}
                                            />
                                        </div>
                                        <div className="flex items-center justify-between mt-2 text-[11px] font-mono">
                                            <span className="text-[var(--ds-text-muted)]">Não feche o app</span>
                                            <span className="font-bold text-[var(--ds-text-accent)]">
                                                {Math.round(processingProgress)}%
                                            </span>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {/* Modais de Lógica (sempre em primeiro plano via ModalPortal + pilha global de teclado) */}
                {/* Renderização do ItemModal (Criar) — RightSubDrawer sempre montado para slide-out suave */}
                <ItemModal
                    isOpen={Boolean(modalConfig)}
                    mode="create"
                    config={modalConfig}
                    standards={cableColorStandards}
                    nodeColorSettings={nodeColorSettings}
                    favoriteColors={favoriteColors}
                    availableTags={modalConfig ? Object.values(projectTags).filter(t => {
                        let targetProjId = activeProjectId;

                        if (modalConfig.mode === 'CABLE') {
                            targetProjId = (modalConfig.fromNode && modalConfig.fromNode._projectId) || activeProjectId;
                        } else if (modalConfig.parentId) {
                            const pItem = items.find(i => i.id === modalConfig.parentId);
                            if (pItem && pItem._projectId) targetProjId = pItem._projectId;
                        }

                        const cleanTagProjectId = String(t._projectId || '').trim();
                        const cleanTargetProjectId = String(targetProjId || '').trim();
                        const cleanActiveProjectId = String(activeProjectId || '').trim();

                        if (!cleanTagProjectId || (!cleanTargetProjectId && !cleanActiveProjectId)) return false;

                        return cleanTagProjectId === cleanTargetProjectId || cleanTagProjectId === cleanActiveProjectId;
                    }) : []}
                    onConfirm={handleModalSubmit}
                    onCancel={() => { setModalConfig(null); cableStartNodeRef.current = null; setCableStartNode(null); }}
                />

                {/* Renderização do AreaModal (Criar / Editar Área) — RightSubDrawer sempre montado */}
                <AreaModal
                    isOpen={Boolean(areaModalConfig)}
                    isEditing={Boolean(areaModalConfig?.id)}
                    initialValue={areaModalConfig?.defaultName}
                    initialColor={areaModalConfig?.color}
                    initialColorOpacity={areaModalConfig?.colorOpacity}
                    initialFillColor={areaModalConfig?.fillColor}
                    initialFillOpacity={areaModalConfig?.fillOpacity}
                    initialTags={areaModalConfig?.tags}
                    initialSpecs={areaModalConfig?.specs}
                    availableTags={areaModalConfig ? Object.values(projectTags).filter(t => {
                        const targetId = String(areaModalConfig.projectId || activeProjectId || '').trim();
                        const activeId = String(activeProjectId || '').trim();
                        const pId = String(t._projectId || '').trim();
                        return pId === targetId || pId === activeId;
                    }) : []}
                    onConfirm={handleSaveArea}
                    onCancel={() => {
                        setAreaModalConfig(null);
                        setPreviewAreaConfig(null);
                    }}
                    onLiveUpdate={(config) => {
                        if (!areaModalConfig) return;
                        setPreviewAreaConfig(prev => ({ ...areaModalConfig, ...prev, ...config }));
                    }}
                />

                {/* Renderização do ItemModal (Editar) — RightSubDrawer sempre montado */}
                <ItemModal
                    isOpen={Boolean(editModalConfig)}
                    mode="edit"
                    {...(editModalConfig || {})}
                    standards={cableColorStandards}
                    nodeColorSettings={nodeColorSettings}
                    favoriteColors={favoriteColors}
                    onCancel={() => setEditModalConfig(null)}
                />
                {standardsModalOpen && (
                    <ModalPortal isOpen={standardsModalOpen} onClose={() => setStandardsModalOpen(false)}>
                        <StandardsModal standards={cableColorStandards} onClose={() => setStandardsModalOpen(false)} onSave={(newStds) => { updateStandardsDB(newStds); setStandardsModalOpen(false); }} />
                    </ModalPortal>
                )}
                {nodeColorsModalOpen && (
                    <ModalPortal isOpen={nodeColorsModalOpen} onClose={() => setNodeColorsModalOpen(false)}>
                        <NodeColorsModal
                            nodeSettings={nodeColorSettings}
                            favoriteColors={favoriteColors}
                            onClose={() => setNodeColorsModalOpen(false)}
                            onSave={(settings, favorites) => { updateNodeColorsDB(settings, favorites); }}
                        />
                    </ModalPortal>
                )}
                {infoModalConfig && (
                    <ModalPortal isOpen={Boolean(infoModalConfig)} onClose={infoModalConfig.onClose || (() => setInfoModalConfig(null))}>
                        <InfoModal {...infoModalConfig} />
                    </ModalPortal>
                )}
                {confirmConfig && (
                    <ModalPortal isOpen={Boolean(confirmConfig)} onClose={() => setConfirmConfig(null)}>
                        <ConfirmModal {...confirmConfig} onClose={() => setConfirmConfig(null)} />
                    </ModalPortal>
                )}
                {alertConfig && (
                    <ModalPortal isOpen={Boolean(alertConfig)} onClose={alertConfig.onClose || (() => setAlertConfig(null))}>
                        <AlertModal {...alertConfig} />
                    </ModalPortal>
                )}
                {reportOpen && (
                    <ModalPortal isOpen={reportOpen} onClose={() => setReportOpen(false)}>
                        <ReportModal items={visibleItems} connections={visibleConnections} onAlertRequest={openAlert} onClose={() => setReportOpen(false)} />
                    </ModalPortal>
                )}

                {/* Galeria de Fotos (Maximizada via RightSubDrawer) */}
                <PhotoGalleryModal
                    isOpen={Boolean(photoModalData)}
                    item={photoModalData}
                    onClose={() => setPhotoModalData(null)}
                    onUpload={handlePhotoUpload}
                    onDelete={handlePhotoDelete}
                    onBatchDelete={handleBatchPhotoDelete}
                    uploading={uploadingPhoto}
                />
                <AddSlotModal
                    isOpen={Boolean(slotModalConfig)}
                    config={slotModalConfig}
                    onConfirm={handleAddSlotConfirm}
                    onCancel={() => setSlotModalConfig(null)}
                />
                {splitModalData && (
                    <ModalPortal isOpen={Boolean(splitModalData)} onClose={() => setSplitModalData(null)}>
                        <SplitModal data={splitModalData} onConfirm={executeSplitCable} onCancel={() => setSplitModalData(null)} />
                    </ModalPortal>
                )}
                {isProfileOpen && auth.currentUser && (
                    <ModalPortal isOpen={isProfileOpen} onClose={() => setIsProfileOpen(false)}>
                        <ProfileModal user={auth.currentUser} onClose={() => setIsProfileOpen(false)} onUpdateName={handleUpdateProfileName} onUpdatePassword={handleUpdatePassword} onDeleteAccount={handleDeleteAccountFull} onLogout={handleLogout} onUpdatePhoto={handleUpdatePhoto} onDeletePhoto={handleDeletePhoto} />
                    </ModalPortal>
                )}
                {traceModalData && (
                    <ModalPortal isOpen={Boolean(traceModalData)} onClose={() => setTraceModalData(null)}>
                        <TraceModal path={traceModalData} onClose={() => setTraceModalData(null)} />
                    </ModalPortal>
                )}
                {isBackupModalOpen && (
                    <ModalPortal isOpen={isBackupModalOpen} onClose={() => setIsBackupModalOpen(false)}>
                        <BackupModal
                            isOpen={isBackupModalOpen}
                            onClose={() => setIsBackupModalOpen(false)}
                            projects={myProjects}
                            onConfirm={(selectedProjects) => {
                                generateBackupFile(
                                    { items, connections, signalNames, portLabels, nodeColorSettings },
                                    selectedProjects
                                );
                                setIsBackupModalOpen(false);
                            }}
                        />
                    </ModalPortal>
                )}

                {isKMLExportModalOpen && (
                    <ModalPortal isOpen={isKMLExportModalOpen} onClose={() => setIsKMLExportModalOpen(false)}>
                        <KMLExportModal
                            isOpen={isKMLExportModalOpen}
                            onClose={() => setIsKMLExportModalOpen(false)}
                            projects={myProjects}
                            allItems={items}
                            visibleItems={visibleItems}
                            visibleProjectIds={visibleProjectIds}
                            selectedFilterTypes={selectedFilterTypes}
                            selectedFilterTags={selectedFilterTags}
                            hiddenItemCount={hiddenItemIds.size}
                            initialMode={kmlExportInitialMode}
                            onConfirm={async (selectedProjects, exportOptions = {}) => {
                                setIsKMLExportModalOpen(false);
                                setIsProcessing(true);
                                setProcessingMessage(`Gerando KML de ${selectedProjects.length} projeto(s)...`);
                                try {
                                    const exportedCount = await downloadKML(
                                        selectedProjects,
                                        {
                                            items,
                                            connections,
                                            allProjects: [...myProjects, ...sharedProjects],
                                            portLabels
                                        },
                                        signalNames,
                                        exportOptions
                                    );
                                    if (exportedCount > 0) {
                                        openAlert(
                                            "Sucesso",
                                            exportOptions?.mode === 'VISIBLE'
                                                ? `${exportedCount} arquivo(s) KML (itens visíveis) gerado(s) com sucesso!`
                                                : `${exportedCount} arquivo(s) KML gerado(s) com sucesso!`
                                        );
                                    } else {
                                        openAlert("Atenção", "Nenhum item disponível para exportar nos projetos selecionados.");
                                    }
                                } catch (e) {
                                    openAlert("Erro", "Falha ao gerar KML. Tente novamente.");
                                } finally {
                                    setIsProcessing(false);
                                    setProcessingMessage('');
                                }
                            }}
                        />
                    </ModalPortal>
                )}

                {duplicatesData && (
                    <ModalPortal isOpen={Boolean(duplicatesData)} onClose={() => { setDuplicatesData(null); setTempCleanItems([]); }}>
                        <DuplicatesModal conflicts={duplicatesData} onCancel={() => { setDuplicatesData(null); setTempCleanItems([]); }} onConfirm={handleDuplicatesResolved} />
                    </ModalPortal>
                )}
                {importModalData && (
                    <ModalPortal isOpen={Boolean(importModalData)} onClose={() => setImportModalData(null)}>
                        <ImportModal colors={importModalData.colors} itemCount={importModalData.items.length} onClose={() => setImportModalData(null)} onConfirm={processImportConfiguration} />
                    </ModalPortal>
                )}
                {fixConnectionsData && (
                    <ModalPortal isOpen={Boolean(fixConnectionsData)} onClose={() => setFixConnectionsData(null)}>
                        <FixConnectionsModal items={fixConnectionsData} onClose={() => setFixConnectionsData(null)} onConfirm={saveImportedData} />
                    </ModalPortal>
                )}
                <NotesModal
                    isOpen={Boolean(notesModalConfig)}
                    title={notesModalConfig?.title}
                    initialNotes={notesModalConfig?.initialNotes}
                    onSave={(newText) => notesModalConfig?.onSave?.(newText)}
                    onClose={() => notesModalConfig?.onClose ? notesModalConfig.onClose() : setNotesModalConfig(null)}
                />
            </div>
        </div>
    );


};
// FIM APP (PRINCIPAL)--------------------------------------------------


export default App; // Export do arquivo completo
