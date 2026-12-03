import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import {
    MousePointer2,
    PackagePlus,
    Ruler,
    FolderOpen,
    FolderClosed,
    RadioTower,
    Sun,
    Moon,
    Settings,
    HouseWifi,
    Route,
    MapPin,
    Tag,
    Hexagon,
} from 'lucide-react';
import { CEOIcon, CTOIcon, PostIcon } from './icons';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

// Largura mínima disponível (entre painéis laterais ou viewport) para exibir a Dock expandida em 1 linha
const COMPACT_BREAKPOINT_PX = 700;

// --- Sub-componente: Botão Genérico do Dock ---
const DockBtn = ({
    icon: Icon,
    hoverIcon: HoverIcon,
    customIcon,
    label,
    isActive = false,
    isSoftActive = false,
    hideTooltip = false,
    onClick,
    onMouseEnter,
    onMouseLeave,
    children,
}) => {
    const [isHovered, setIsHovered] = useState(false);
    const DisplayIcon = (isHovered && HoverIcon) ? HoverIcon : Icon;

    return (
        <button
            type="button"
            onClick={onClick}
            onMouseEnter={(e) => {
                setIsHovered(true);
                if (onMouseEnter) onMouseEnter(e);
            }}
            onMouseLeave={(e) => {
                setIsHovered(false);
                if (onMouseLeave) onMouseLeave(e);
            }}
            aria-pressed={isActive}
            aria-label={label}
            className={cn(
                'group relative flex flex-col items-center justify-center w-10 h-10 md:w-9 md:h-9 rounded-full transition-all duration-200 shrink-0 active:scale-95',
                isActive
                    ? 'bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-md scale-105'
                    : isSoftActive
                        ? 'bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] hover:bg-[var(--ds-brand-primary)] hover:text-[var(--ds-brand-on-primary)]'
                        : 'bg-transparent text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-subtle)] hover:text-[var(--ds-text-primary)]'
            )}
        >
            {customIcon || (DisplayIcon && <DisplayIcon size={ICON_SIZES.lg} />)}

            {/* Permite injeção de badges dentro do botão genérico */}
            {children}

            {/* Tooltip padronizado (apenas em dispositivos com mouse/hover real e oculto quando submenu está aberto) */}
            {!hideTooltip && (
                <span
                    className="hidden [@media(hover:hover)_and_(pointer:fine)]:block pointer-events-none absolute -top-10 left-1/2 -translate-x-1/2 opacity-0 scale-90 group-hover:opacity-100 group-hover:scale-100 group-hover:-translate-y-1 transition-all duration-200 bg-[var(--ds-surface-card)] text-[var(--ds-text-primary)] border border-[var(--ds-border-default)] text-[10px] font-bold px-2.5 py-1 rounded-lg shadow-xl whitespace-nowrap z-10"
                    aria-hidden="true"
                >
                    {label}
                </span>
            )}
        </button>
    );
};

const Divider = () => (
    <div className="hidden md:block w-px h-6 bg-[var(--ds-border-default)] mx-0.5 shrink-0" aria-hidden="true" />
);

// --- Componente Principal: Dock ---
const Dock = ({
    activeTool,
    setActiveTool,
    isDarkMode,
    setIsDarkMode,
    onOpenSettings,
    onManageProjects,
    isProjectManagerOpen = false,
    pendingNotificationsCount = 0,
    isTagFilterOpen = false,
    toggleTagFilter,
    activeFilterCount = 0,
}) => {
    const [activeCategory, setActiveCategory] = useState(null);
    const [isCompact, setIsCompact] = useState(() =>
        typeof window !== 'undefined' ? window.innerWidth < 1100 : false
    );
    const dockRef = useRef(null);
    const closeTimerRef = useRef(null);

    const cancelPendingClose = useCallback(() => {
        if (closeTimerRef.current) {
            clearTimeout(closeTimerRef.current);
            closeTimerRef.current = null;
        }
    }, []);

    const scheduleClose = useCallback(() => {
        cancelPendingClose();
        closeTimerRef.current = setTimeout(() => {
            setActiveCategory(null);
            closeTimerRef.current = null;
        }, 180);
    }, [cancelPendingClose]);

    const openCategoryHover = useCallback((catId) => {
        cancelPendingClose();
        setActiveCategory(catId);
    }, [cancelPendingClose]);

    const closeImmediate = useCallback(() => {
        cancelPendingClose();
        setActiveCategory(null);
    }, [cancelPendingClose]);

    useEffect(() => () => cancelPendingClose(), [cancelPendingClose]);

    // Observa a largura útil disponível para a Dock (inclusive quando painéis laterais estreitam a área central)
    useEffect(() => {
        const el = dockRef.current;
        if (!el) return;

        const measure = () => {
            const availableWidth = el.clientWidth;
            const compact = availableWidth < COMPACT_BREAKPOINT_PX;
            setIsCompact(compact);
            if (!compact) {
                setActiveCategory(null);
            }
        };

        measure();

        if (typeof ResizeObserver !== 'undefined') {
            const ro = new ResizeObserver(measure);
            ro.observe(el);
            return () => ro.disconnect();
        }

        window.addEventListener('resize', measure);
        return () => window.removeEventListener('resize', measure);
    }, []);

    const categories = useMemo(() => [
        {
            id: 'select',
            defaultIcon: MousePointer2,
            label: 'Seleção',
            items: [
                { id: 'SELECT', icon: MousePointer2, label: 'Ponteiro', action: () => setActiveTool('SELECT') },
                { id: 'MEASURE', icon: Ruler, label: 'Régua', action: () => setActiveTool('MEASURE') },
            ],
        },
        {
            id: 'add',
            defaultIcon: PackagePlus,
            label: 'Adicionar',
            items: [
                { id: 'ADD_POP', icon: HouseWifi, label: 'POP', action: () => setActiveTool('ADD_POP') },
                { id: 'ADD_CEO', icon: CEOIcon, label: 'CEO', action: () => setActiveTool('ADD_CEO') },
                { id: 'ADD_CTO', icon: CTOIcon, label: 'CTO', action: () => setActiveTool('ADD_CTO') },
                { id: 'ADD_CABLE', icon: Route, label: 'Cabo', action: () => setActiveTool('ADD_CABLE') },
                { id: 'ADD_TOWER', icon: RadioTower, label: 'Torre', action: () => setActiveTool('ADD_TOWER') },
                { id: 'ADD_POST', icon: PostIcon, label: 'Poste', action: () => setActiveTool('ADD_POST') },
                { id: 'ADD_OBJECT', icon: MapPin, label: 'Objeto', action: () => setActiveTool('ADD_OBJECT') },
                { id: 'ADD_AREA', icon: Hexagon, label: 'Área', action: () => setActiveTool('ADD_AREA') },
            ],
        },
    ], [setActiveTool]);

    useEffect(() => {
        if (!activeCategory) return;
        const handleClickOutside = (e) => {
            if (dockRef.current && !dockRef.current.contains(e.target)) {
                closeImmediate();
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('touchstart', handleClickOutside);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('touchstart', handleClickOutside);
        };
    }, [activeCategory, closeImmediate]);

    const isFilterBtnActive = Boolean(isTagFilterOpen || activeFilterCount > 0);

    return (
        <div
            ref={dockRef}
            className="dock-wrapper absolute bottom-4 md:bottom-6 left-1/2 -translate-x-1/2 z-[50] flex flex-col items-center w-full max-w-[calc(100%-32px)] pointer-events-none"
        >
            {/* --- SUB-MENU (modo compacto, com ponte de hover sem vão morto) --- */}
            {isCompact && activeCategory && (
                <div
                    className="pointer-events-auto pb-2.5 max-w-full flex justify-center"
                    onMouseEnter={cancelPendingClose}
                    onMouseLeave={scheduleClose}
                >
                    <div
                        className="inline-flex flex-wrap max-w-full justify-center gap-1.5 animate-in fade-in slide-in-from-bottom-2 duration-150 p-1.5 bg-[var(--ds-surface-glass)] border border-[var(--ds-border-default)] backdrop-blur-xl shadow-2xl rounded-[32px]"
                        role="menu"
                    >
                        {categories.find((c) => c.id === activeCategory)?.items.map((item) => {
                            const isItemActive = activeTool === item.id;
                            return (
                                <button
                                    key={item.id}
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                        item.action();
                                        closeImmediate();
                                    }}
                                    className={cn(
                                        'flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] md:text-xs font-bold transition-all duration-200 whitespace-nowrap active:scale-95',
                                        isItemActive
                                            ? 'bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-sm'
                                            : 'bg-transparent text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-subtle)] hover:text-[var(--ds-text-primary)]'
                                    )}
                                >
                                    <item.icon size={ICON_SIZES.xs} />
                                    <span>{item.label}</span>
                                </button>
                            );
                        })}
                    </div>
                </div>
            )}

            {/* --- LINHA INFERIOR: MINI-DOCK PROJETOS + DOCK PRINCIPAL --- */}
            <div className="flex items-center justify-center gap-2.5 max-w-full">
                {/* Mini-Dock isolado para Projetos (destaque visual à esquerda) */}
                <div
                    onMouseEnter={closeImmediate}
                    className="pointer-events-auto inline-flex items-center justify-center p-2 md:p-2.5 bg-[var(--ds-surface-glass)] border border-[var(--ds-border-default)] backdrop-blur-xl rounded-full shadow-2xl shrink-0"
                    role="toolbar"
                    aria-label="Gerenciador de Projetos"
                >
                    <DockBtn
                        icon={isProjectManagerOpen ? FolderOpen : FolderClosed}
                        hoverIcon={FolderOpen}
                        label={isProjectManagerOpen ? 'Ocultar Projetos' : 'Projetos'}
                        isActive={isProjectManagerOpen}
                        onMouseEnter={closeImmediate}
                        onClick={() => {
                            onManageProjects();
                            closeImmediate();
                        }}
                    >
                        {pendingNotificationsCount > 0 && !isProjectManagerOpen && (
                            <span className="absolute -top-1 -right-1 flex items-center justify-center min-w-[16px] h-4 px-1 text-[9px] font-black text-white bg-[var(--ds-error-solid)] rounded-full shadow-sm animate-in zoom-in">
                                {pendingNotificationsCount}
                            </span>
                        )}
                    </DockBtn>
                </div>

                {/* Dock Principal (formato arredondado unificado em todas as telas) */}
                <div
                    onMouseEnter={cancelPendingClose}
                    onMouseLeave={scheduleClose}
                    className="pointer-events-auto inline-flex flex-wrap max-w-full items-center justify-center gap-2 px-3 md:px-4 py-2 md:py-2.5 bg-[var(--ds-surface-glass)] border border-[var(--ds-border-default)] backdrop-blur-xl rounded-[32px] shadow-2xl"
                    role="toolbar"
                    aria-label="Ferramentas principais"
                >
                    {/* Categorias e Ferramentas (Compacto vs. Expandido via ResizeObserver) */}
                {categories.map((cat, catIdx) => {
                    const activeItem = cat.items.find((item) => item.id === activeTool);
                    const currentIcon = activeItem ? activeItem.icon : cat.defaultIcon;
                    const isCatActive = activeCategory === cat.id;

                    if (isCompact) {
                        return (
                            <DockBtn
                                key={cat.id}
                                icon={currentIcon}
                                label={cat.label}
                                isActive={isCatActive}
                                isSoftActive={!isCatActive && Boolean(activeItem)}
                                hideTooltip={isCatActive}
                                onClick={() => {
                                    cancelPendingClose();
                                    setActiveCategory(isCatActive ? null : cat.id);
                                }}
                                onMouseEnter={() => openCategoryHover(cat.id)}
                            />
                        );
                    }

                    return (
                        <React.Fragment key={cat.id}>
                            <div className="flex items-center gap-2">
                                {cat.items.map((item) => (
                                    <DockBtn
                                        key={item.id}
                                        icon={item.icon}
                                        label={item.label}
                                        isActive={activeTool === item.id}
                                        onClick={() => {
                                            item.action();
                                            closeImmediate();
                                        }}
                                    />
                                ))}
                            </div>

                            {catIdx < categories.length - 1 && <Divider />}
                        </React.Fragment>
                    );
                })}

                <Divider />

                {/* Tema (rotação suave 180° padronizada via DS.motion) */}
                <DockBtn
                    label={isDarkMode ? 'Modo Claro' : 'Modo Escuro'}
                    isActive={false}
                    onMouseEnter={closeImmediate}
                    onClick={() => setIsDarkMode(!isDarkMode)}
                    customIcon={
                        <span className={DS.motion.themeIconWrapper}>
                            <Sun
                                size={ICON_SIZES.lg}
                                className={cn(
                                    'text-[var(--ds-brand-primary)]',
                                    isDarkMode ? DS.motion.themeSunActive : DS.motion.themeSunHidden
                                )}
                            />
                            <Moon
                                size={ICON_SIZES.lg}
                                className={cn(
                                    'text-[var(--ds-text-primary)]',
                                    isDarkMode ? DS.motion.themeMoonHidden : DS.motion.themeMoonActive
                                )}
                            />
                        </span>
                    }
                />

                <Divider />

                {/* Explorador & Filtros */}
                <DockBtn
                    icon={Tag}
                    label="Explorador & Filtros"
                    isActive={isFilterBtnActive}
                    onMouseEnter={closeImmediate}
                    onClick={() => {
                        toggleTagFilter();
                        closeImmediate();
                    }}
                >
                    {activeFilterCount > 0 && (
                        <span
                            className={cn(
                                'absolute -top-1 -right-1 flex items-center justify-center min-w-[16px] h-4 px-1 text-[9px] font-black rounded-full shadow-sm animate-in zoom-in',
                                isFilterBtnActive
                                    ? 'bg-[var(--ds-surface-card)] text-[var(--ds-text-primary)] border border-[var(--ds-border-default)]'
                                    : 'bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)]'
                            )}
                        >
                            {activeFilterCount}
                        </span>
                    )}
                </DockBtn>

                {/* Configurações */}
                <DockBtn
                    icon={Settings}
                    label="Configurações"
                    isActive={false}
                    onMouseEnter={closeImmediate}
                    onClick={() => {
                        onOpenSettings();
                        closeImmediate();
                    }}
                />
                </div>
            </div>
        </div>
    );
};

export default Dock;
