import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
    X,
    Search,
    Tag,
    Eye,
    EyeOff,
    ChevronLeft,
    ChevronRight,
    ChevronUp,
    ChevronDown,
    SlidersHorizontal,
    Crosshair,
    Copy,
    Check,
    Navigation,
    DoorOpen,
    Edit3,
    Trash2,
    MoreVertical,
    Hexagon,
    Layers,
    RotateCcw,
    Download,
} from 'lucide-react';
import { ITEM_TYPES } from '../config/constants';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

const TYPE_ORDER = ['POP', 'CEO', 'CTO', 'TOWER', 'POST', 'CABLE', 'AREA', 'OBJECT'];

const SHORT_TYPE_LABELS = {
    POP: 'POP',
    CEO: 'CEO',
    CTO: 'CTO',
    TOWER: 'Torre',
    POST: 'Poste',
    CABLE: 'Cabo',
    AREA: 'Área',
    OBJECT: 'Objeto',
};

const PAGE_SIZE = 60;
const DRAG_THRESHOLD_PX = 45;

// Cópia resiliente para área de transferência (funciona em HTTPS, localhost, HTTP na rede local e WebViews mobile)
const copyTextToClipboard = async (text) => {
    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // Segue para o fallback via textarea
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
};

const MapExplorerPanel = ({
    isOpen,
    onClose,
    isMaximized,
    onToggleMaximize,
    mapItems = [],
    projectTags = {},
    selectedFilterTypes = [],
    setSelectedFilterTypes,
    selectedFilterTags = [],
    setSelectedFilterTags,
    hiddenItemIds,
    onToggleItemVisibility,
    onSetManyItemsVisibility,
    onClearHiddenItems,
    getItemFocusCoords,
    onFlyToItem,
    onOpenDetails,
    onEditItem,
    onDeleteItem,
    onExportKML,
}) => {
    const [searchQuery, setSearchQuery] = useState('');
    const [filtersExpanded, setFiltersExpanded] = useState(true);
    const [expandedActionsId, setExpandedActionsId] = useState(null);
    const [copiedItemId, setCopiedItemId] = useState(null);
    const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);

    // Estado de arraste vertical do cabeçalho no smartphone
    const dragStateRef = useRef({ active: false, startY: 0, deltaY: 0, didDrag: false });
    const [dragOffsetY, setDragOffsetY] = useState(0);
    const [isDraggingSheet, setIsDraggingSheet] = useState(false);

    // Reseta paginação e menu expandido ao mudar filtros/busca
    useEffect(() => {
        setVisibleLimit(PAGE_SIZE);
        setExpandedActionsId(null);
    }, [searchQuery, selectedFilterTypes, selectedFilterTags, isOpen]);

    // Reseta estado de arraste quando fecha
    useEffect(() => {
        if (!isOpen) {
            dragStateRef.current = { active: false, startY: 0, deltaY: 0, didDrag: false };
            setDragOffsetY(0);
            setIsDraggingSheet(false);
        }
    }, [isOpen]);

    // --- GESTOS DE ARRASTE DO CABEÇALHO NO SMARTPHONE ---
    const startHeaderDrag = (clientY) => {
        if (typeof window !== 'undefined' && window.innerWidth >= 768) return;
        dragStateRef.current = { active: true, startY: clientY, deltaY: 0, didDrag: false };
        setIsDraggingSheet(true);
    };

    const moveHeaderDrag = (clientY) => {
        const state = dragStateRef.current;
        if (!state.active) return;
        const deltaY = clientY - state.startY;
        state.deltaY = deltaY;
        if (Math.abs(deltaY) > 10) {
            state.didDrag = true;
        }
        // Limita o deslocamento visual ao arrastar para cima quando já maximizado
        const clamped = isMaximized ? Math.max(0, deltaY) : Math.max(-180, deltaY);
        setDragOffsetY(clamped);
    };

    const endHeaderDrag = () => {
        const state = dragStateRef.current;
        if (!state.active) return;
        const { deltaY } = state;
        dragStateRef.current = { active: false, startY: 0, deltaY: 0, didDrag: state.didDrag };
        setIsDraggingSheet(false);
        setDragOffsetY(0);

        if (deltaY < -DRAG_THRESHOLD_PX) {
            // Arrastou para cima -> expande
            if (!isMaximized) onToggleMaximize(true);
        } else if (deltaY > DRAG_THRESHOLD_PX) {
            // Arrastou para baixo -> se expandido recolhe; se recolhido fecha
            if (isMaximized) {
                onToggleMaximize(false);
            } else {
                onClose();
            }
        }
    };

    const handleHeaderTouchStart = (e) => {
        if (e.touches.length !== 1) return;
        startHeaderDrag(e.touches[0].clientY);
    };

    const handleHeaderTouchMove = (e) => {
        if (!dragStateRef.current.active || e.touches.length !== 1) return;
        moveHeaderDrag(e.touches[0].clientY);
    };

    const handleHeaderTouchEnd = () => {
        endHeaderDrag();
    };

    const handleHeaderPointerDown = (e) => {
        // Evita duplicação com eventos touch nativos em dispositivos móveis
        if (e.pointerType === 'touch') return;
        if (e.button !== 0) return;
        if (e.target.closest('button')) return;
        startHeaderDrag(e.clientY);
        e.currentTarget.setPointerCapture?.(e.pointerId);
    };

    const handleHeaderPointerMove = (e) => {
        if (e.pointerType === 'touch') return;
        moveHeaderDrag(e.clientY);
    };

    const handleHeaderPointerUp = (e) => {
        if (e.pointerType === 'touch') return;
        endHeaderDrag();
    };

    // Contagem por tipo considerando apenas os itens dos projetos visíveis
    const availableTypes = useMemo(() => {
        const counts = {};
        mapItems.forEach((item) => {
            if (!item?.type) return;
            counts[item.type] = (counts[item.type] || 0) + 1;
        });

        const ordered = TYPE_ORDER.filter((t) => counts[t] > 0);
        Object.keys(counts).forEach((t) => {
            if (!ordered.includes(t)) ordered.push(t);
        });

        return ordered.map((type) => ({
            type,
            count: counts[type],
            label: SHORT_TYPE_LABELS[type] || ITEM_TYPES[type]?.label || type,
        }));
    }, [mapItems]);

    // Tags únicas dos projetos visíveis, ordenadas alfabeticamente
    const uniqueTags = useMemo(() => {
        return Array.from(new Set(Object.values(projectTags).map((t) => t?.name).filter(Boolean)))
            .sort((a, b) => a.localeCompare(b, 'pt-BR', { numeric: true }));
    }, [projectTags]);

    // Itens filtrados para a lista lateral (obedece projetos visíveis + tipo + tag + busca)
    // Mantém itens em hiddenItemIds visíveis na lista para que possam ser reexibidos
    const filteredItems = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();

        return mapItems
            .filter((item) => {
                if (selectedFilterTypes.length > 0 && !selectedFilterTypes.includes(item.type)) {
                    return false;
                }

                if (selectedFilterTags.length > 0) {
                    const itemTagNames = (item.tags || [])
                        .map((tId) => projectTags[tId]?.name)
                        .filter(Boolean);
                    if (!itemTagNames.some((name) => selectedFilterTags.includes(name))) {
                        return false;
                    }
                }

                if (q) {
                    const nameMatch = String(item.name || '').toLowerCase().includes(q);
                    const typeMatch = (SHORT_TYPE_LABELS[item.type] || item.type || '').toLowerCase().includes(q);
                    if (!nameMatch && !typeMatch) return false;
                }

                return true;
            })
            .sort((a, b) =>
                String(a.name || '').localeCompare(String(b.name || ''), 'pt-BR', { numeric: true, sensitivity: 'base' })
            );
    }, [mapItems, selectedFilterTypes, selectedFilterTags, searchQuery, projectTags]);

    const displayedItems = useMemo(
        () => filteredItems.slice(0, visibleLimit),
        [filteredItems, visibleLimit]
    );

    const hiddenInFilteredCount = useMemo(() => {
        if (!hiddenItemIds || hiddenItemIds.size === 0) return 0;
        return filteredItems.reduce((acc, item) => acc + (hiddenItemIds.has(item.id) ? 1 : 0), 0);
    }, [filteredItems, hiddenItemIds]);

    const totalHiddenInVisibleProjects = useMemo(() => {
        if (!hiddenItemIds || hiddenItemIds.size === 0) return 0;
        return mapItems.reduce((acc, item) => acc + (hiddenItemIds.has(item.id) ? 1 : 0), 0);
    }, [mapItems, hiddenItemIds]);

    const hasActiveFilters =
        selectedFilterTypes.length > 0 ||
        selectedFilterTags.length > 0 ||
        searchQuery.trim().length > 0;

    const handleClearAllFilters = () => {
        setSelectedFilterTypes([]);
        setSelectedFilterTags([]);
        setSearchQuery('');
    };

    const handleToggleType = (type) => {
        setSelectedFilterTypes((prev) =>
            prev.includes(type) ? prev.filter((t) => t !== type) : [...prev, type]
        );
    };

    const handleToggleTag = (tagName) => {
        setSelectedFilterTags((prev) =>
            prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName]
        );
    };

    const handleFlyClick = (item) => {
        if (onFlyToItem) onFlyToItem(item);
        // No smartphone, se estiver maximizado, restaura para meia-tela para mostrar o mapa voando
        if (isMaximized && typeof window !== 'undefined' && window.innerWidth < 768) {
            onToggleMaximize(false);
        }
    };

    const handleCopyCoords = async (e, item) => {
        e.stopPropagation();
        const coords = getItemFocusCoords
            ? getItemFocusCoords(item)
            : (item.lat != null && item.lng != null ? [item.lat, item.lng] : null);
        if (!coords) return;

        const ok = await copyTextToClipboard(`${coords[0]}, ${coords[1]}`);
        if (ok) {
            setCopiedItemId(item.id);
            setTimeout(() => {
                setCopiedItemId((prev) => (prev === item.id ? null : prev));
            }, 1800);
        }
    };

    const handleOpenMaps = (e, item) => {
        e.stopPropagation();
        const coords = getItemFocusCoords
            ? getItemFocusCoords(item)
            : (item.lat != null && item.lng != null ? [item.lat, item.lng] : null);
        if (!coords) return;
        window.open(`https://www.google.com/maps/search/?api=1&query=${coords[0]},${coords[1]}`, '_blank', 'noopener,noreferrer');
    };

    const handleScrollList = (e) => {
        const el = e.currentTarget;
        if (visibleLimit < filteredItems.length && el.scrollTop + el.clientHeight >= el.scrollHeight - 120) {
            setVisibleLimit((prev) => prev + PAGE_SIZE);
        }
    };

    const renderTypeIcon = (type, color, size = ICON_SIZES.sm) => {
        const IconComp = ITEM_TYPES[type]?.icon;
        const style = color ? { color } : undefined;
        if (IconComp) {
            return <IconComp size={size} style={style} className="shrink-0" />;
        }
        if (type === 'AREA') {
            return <Hexagon size={size} style={style} className="shrink-0" />;
        }
        return <Layers size={size} style={style} className="shrink-0" />;
    };

    const allFilteredHidden = filteredItems.length > 0 && hiddenInFilteredCount === filteredItems.length;

    return (
        <div
            style={
                isDraggingSheet && dragOffsetY !== 0
                    ? { transform: `translateY(${dragOffsetY}px)` }
                    : undefined
            }
            className={cn(
                // Base compartilhada: bottom-sheet no mobile, painel lateral direito no desktop
                'fixed z-[140] bg-[var(--ds-surface-page)] border-[var(--ds-border-default)] flex flex-col',
                !isDraggingSheet && 'transition-[transform,height,width] duration-300 ease-in-out',
                // Mobile: bottom sheet (48dvh ou 100dvh quando maximizado)
                'inset-x-0 bottom-0 border-t rounded-t-2xl',
                isMaximized ? 'h-[100dvh] rounded-t-none border-t-0' : 'h-[48dvh]',
                // Desktop: painel lateral direito fixo (24rem ou 100vw quando maximizado)
                'md:inset-x-auto md:inset-y-0 md:right-0 md:h-full md:border-t-0 md:border-l md:rounded-none',
                isMaximized ? 'md:w-[100vw] md:border-l-0' : 'md:w-[24rem]',
                // Entrada/saída suave (vertical no mobile, horizontal no desktop)
                isOpen
                    ? 'translate-y-0 md:translate-y-0 md:translate-x-0 pointer-events-auto shadow-2xl'
                    : 'translate-y-full md:translate-y-0 md:translate-x-full pointer-events-none shadow-none'
            )}
            aria-hidden={!isOpen}
            data-map-inset={isOpen && !isMaximized ? 'right-or-bottom' : undefined}
        >
            {/* ALÇA DESKTOP: centralizada verticalmente na borda esquerda (igual ao DetailPanel) */}
            {isOpen && (
                <button
                    type="button"
                    onClick={() => onToggleMaximize(!isMaximized)}
                    className={cn(
                        DS.drawer.expandHandle,
                        isMaximized ? 'left-1.5' : '-left-3.5'
                    )}
                    title={isMaximized ? 'Restaurar painel lateral' : 'Maximizar painel'}
                    aria-label={isMaximized ? 'Restaurar painel lateral' : 'Maximizar painel'}
                >
                    {isMaximized ? <ChevronRight size={15} /> : <ChevronLeft size={15} />}
                </button>
            )}

            {/* ZONA ARRASTÁVEL NO SMARTPHONE (Alça superior + Cabeçalho) */}
            <div
                onTouchStart={handleHeaderTouchStart}
                onTouchMove={handleHeaderTouchMove}
                onTouchEnd={handleHeaderTouchEnd}
                onTouchCancel={handleHeaderTouchEnd}
                onPointerDown={handleHeaderPointerDown}
                onPointerMove={handleHeaderPointerMove}
                onPointerUp={handleHeaderPointerUp}
                onPointerCancel={handleHeaderPointerUp}
                className={cn(
                    'shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)] touch-none md:touch-auto select-none',
                    !isMaximized && 'rounded-t-2xl md:rounded-none'
                )}
            >
                {/* ALÇA SMARTPHONE: apenas ícone (sem texto), espelhando a alça do desktop */}
                <div className="md:hidden flex items-center justify-center pt-2 pb-0.5">
                    <button
                        type="button"
                        onClick={() => {
                            if (dragStateRef.current.didDrag) {
                                dragStateRef.current.didDrag = false;
                                return;
                            }
                            onToggleMaximize(!isMaximized);
                        }}
                        className="w-14 h-6 rounded-full bg-[var(--ds-brand-primary)] hover:bg-[var(--ds-brand-primary-hover)] border border-black/15 text-[var(--ds-brand-on-primary)] shadow-md flex items-center justify-center active:scale-95 transition-all"
                        title={isMaximized ? 'Restaurar para ver o mapa' : 'Maximizar lista'}
                        aria-label={isMaximized ? 'Restaurar para ver o mapa' : 'Maximizar lista'}
                    >
                        {isMaximized ? <ChevronDown size={ICON_SIZES.sm} /> : <ChevronUp size={ICON_SIZES.sm} />}
                    </button>
                </div>

                {/* CABEÇALHO DO PAINEL */}
                <div className="px-4 py-3 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center shrink-0">
                            <SlidersHorizontal size={ICON_SIZES.md} className="text-[var(--ds-text-accent)]" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-sm font-extrabold text-[var(--ds-text-primary)] truncate">
                                Explorador & Filtros
                            </h2>
                            <p className={cn(DS.text.muted, 'truncate')}>
                                {filteredItems.length} de {mapItems.length} {mapItems.length === 1 ? 'item' : 'itens'}
                                {totalHiddenInVisibleProjects > 0 && ` • ${totalHiddenInVisibleProjects} oculto${totalHiddenInVisibleProjects > 1 ? 's' : ''}`}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {onExportKML && (
                            <button
                                type="button"
                                onClick={onExportKML}
                                className={cn(DS.button.hoverExpandBase, DS.button.hoverExpandIdle)}
                                title="Exportar KML dos itens visíveis"
                                aria-label="Exportar KML dos itens visíveis"
                            >
                                <Download size={ICON_SIZES.sm} className="shrink-0" />
                                <span className={DS.button.hoverExpandLabel}>KML</span>
                            </button>
                        )}
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearAllFilters}
                                className={cn(
                                    DS.button.hoverExpandBase,
                                    'bg-[var(--ds-brand-primary)] hover:bg-[var(--ds-brand-primary-hover)] border-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-sm'
                                )}
                                title="Limpar todos os filtros"
                                aria-label="Limpar todos os filtros"
                            >
                                <RotateCcw size={ICON_SIZES.sm} className="shrink-0" />
                                <span className={DS.button.hoverExpandLabel}>Limpar</span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className={DS.button.iconSurface}
                            title="Fechar"
                            aria-label="Fechar explorador"
                        >
                            <X size={ICON_SIZES.md} />
                        </button>
                    </div>
                </div>
            </div>

            {/* BUSCA + FILTROS RETRÁTEIS */}
            <div className="px-4 pt-3 pb-3 border-b border-[var(--ds-border-default)] bg-[var(--ds-surface-card)]/70 space-y-3 shrink-0">
                {/* Campo de busca padronizado */}
                <div className={DS.input.wrapper}>
                    <Search size={ICON_SIZES.sm} className={DS.input.leftIcon} />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Buscar item na lista..."
                        className={cn(DS.input.base, DS.input.withLeftIcon, DS.input.withRightIcon, 'py-2.5 text-sm')}
                    />
                    {searchQuery && (
                        <button
                            type="button"
                            onClick={() => setSearchQuery('')}
                            className={DS.input.rightButton}
                            aria-label="Limpar busca"
                        >
                            <X size={ICON_SIZES.sm} />
                        </button>
                    )}
                </div>

                {/* Toggle da seção de filtros (padrão CollapsibleSection dos nós) */}
                <button
                    type="button"
                    onClick={() => setFiltersExpanded((prev) => !prev)}
                    aria-expanded={filtersExpanded}
                    className="w-full py-1.5 flex items-center gap-2.5 group select-none text-left"
                >
                    <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-[var(--ds-text-secondary)] group-hover:text-[var(--ds-text-primary)] transition-colors shrink-0">
                        {filtersExpanded ? (
                            <ChevronDown size={15} className="text-[var(--ds-text-accent)] shrink-0" />
                        ) : (
                            <ChevronRight size={15} className="text-[var(--ds-text-muted)] group-hover:text-[var(--ds-text-accent)] transition-colors shrink-0" />
                        )}
                        <SlidersHorizontal size={13} className="text-[var(--ds-text-accent)] shrink-0" />
                        <span>Filtros (Tipo & Tags)</span>
                    </span>

                    <span className="flex-1 h-px bg-[var(--ds-border-default)] group-hover:bg-[var(--ds-border-hover)] transition-colors" />

                    {(selectedFilterTypes.length + selectedFilterTags.length) > 0 && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] shrink-0">
                            {selectedFilterTypes.length + selectedFilterTags.length}
                        </span>
                    )}
                </button>

                {filtersExpanded && (
                    <div className="space-y-3 max-h-[28vh] md:max-h-[34vh] overflow-y-auto pr-0.5 custom-scrollbar">
                        {/* Filtro por Tipo — ícones uniformes + padrão DS.button.selectable* */}
                        {availableTypes.length > 0 && (
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <span className={DS.text.label}>Tipo de Item</span>
                                    {selectedFilterTypes.length > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => setSelectedFilterTypes([])}
                                            className="text-xs font-bold text-[var(--ds-text-muted)] hover:text-[var(--ds-error-text)] underline py-0.5 transition-colors"
                                        >
                                            Limpar tipos
                                        </button>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {availableTypes.map(({ type, count, label }) => {
                                        const active = selectedFilterTypes.includes(type);
                                        return (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => handleToggleType(type)}
                                                className={cn(
                                                    DS.button.selectableBase,
                                                    'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]',
                                                    active ? DS.button.selectableActive : DS.button.selectableIdle
                                                )}
                                            >
                                                {renderTypeIcon(type, undefined, ICON_SIZES.xs)}
                                                <span>{label}</span>
                                                <span
                                                    className={cn(
                                                        'text-[10px] px-1.5 py-0.5 md:px-1 md:py-0 rounded font-bold',
                                                        active
                                                            ? 'bg-[var(--ds-brand-primary)]/25 text-[var(--ds-text-accent)]'
                                                            : 'bg-[var(--ds-surface-card)] text-[var(--ds-text-muted)]'
                                                    )}
                                                >
                                                    {count}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}

                        {/* Filtro por Tags — padrão DS.button.selectable* */}
                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <span className={cn(DS.text.label, 'flex items-center gap-1.5')}>
                                    <Tag size={ICON_SIZES.xs} /> Tags dos Projetos Visíveis
                                </span>
                                {selectedFilterTags.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedFilterTags([])}
                                        className="text-xs font-bold text-[var(--ds-text-muted)] hover:text-[var(--ds-error-text)] underline py-0.5 transition-colors"
                                    >
                                        Limpar tags
                                    </button>
                                )}
                            </div>
                            {uniqueTags.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                    {uniqueTags.map((tagName) => {
                                        const active = selectedFilterTags.includes(tagName);
                                        return (
                                            <button
                                                key={tagName}
                                                type="button"
                                                onClick={() => handleToggleTag(tagName)}
                                                className={cn(
                                                    DS.button.selectableBase,
                                                    'px-3 py-1.5 text-xs md:px-2.5 md:py-1 md:text-[11px]',
                                                    active ? DS.button.selectableActive : DS.button.selectableIdle
                                                )}
                                            >
                                                {tagName}
                                            </button>
                                        );
                                    })}
                                </div>
                            ) : (
                                <p className={cn(DS.text.muted, 'italic')}>
                                    Nenhuma tag nos projetos visíveis.
                                </p>
                            )}
                        </div>
                    </div>
                )}
            </div>

            {/* CABEÇALHO DA LISTA (mesma aparência visual da seção de filtros, sem colapsar) */}
            {(filteredItems.length > 0 || totalHiddenInVisibleProjects > 0) && (
                <div className="px-4 py-2.5 bg-[var(--ds-surface-page)] flex items-center gap-2.5 shrink-0 select-none">
                    <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-[var(--ds-text-secondary)] shrink-0">
                        <Layers size={13} className="text-[var(--ds-text-accent)] shrink-0" />
                        <span>Lista do Mapa</span>
                    </span>

                    <span className="flex-1 h-px bg-[var(--ds-border-default)]" />

                    <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] shrink-0">
                        {filteredItems.length}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                        {totalHiddenInVisibleProjects > 0 && (
                            <button
                                type="button"
                                onClick={onClearHiddenItems}
                                className={cn(DS.button.textLink, 'flex items-center gap-1 text-[11px]')}
                                title="Reexibir todos os itens ocultos"
                            >
                                <Eye size={13} />
                                <span>Mostrar ({totalHiddenInVisibleProjects})</span>
                            </button>
                        )}
                        {filteredItems.length > 0 && (
                            <button
                                type="button"
                                onClick={() => {
                                    const ids = filteredItems.map((i) => i.id);
                                    onSetManyItemsVisibility(ids, !allFilteredHidden);
                                }}
                                className="flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-subtle)] hover:text-[var(--ds-text-primary)] transition-colors"
                                title={allFilteredHidden ? 'Mostrar todos os itens filtrados no mapa' : 'Ocultar todos os itens filtrados no mapa'}
                            >
                                {allFilteredHidden ? <Eye size={13} /> : <EyeOff size={13} />}
                                <span>{allFilteredHidden ? 'Mostrar' : 'Ocultar'}</span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* LISTA PLANA DE ITENS (ESTILO GOOGLE EARTH SEM PASTAS) */}
            <div
                onScroll={handleScrollList}
                className="flex-1 overflow-y-auto p-3 space-y-2 custom-scrollbar"
            >
                {displayedItems.length === 0 ? (
                    <div className="h-full min-h-[120px] flex flex-col items-center justify-center text-center px-4 py-8 text-[var(--ds-text-muted)]">
                        <Layers size={ICON_SIZES.feature} className="mb-2 opacity-40" />
                        <p className="text-sm font-semibold text-[var(--ds-text-secondary)]">
                            {mapItems.length === 0
                                ? 'Nenhum projeto visível no mapa'
                                : 'Nenhum item encontrado com os filtros atuais'}
                        </p>
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={handleClearAllFilters}
                                className={cn(DS.button.primary, 'mt-3 py-2.5 px-4 text-xs')}
                            >
                                Limpar filtros
                            </button>
                        )}
                    </div>
                ) : (
                    <>
                        {displayedItems.map((item) => {
                            const isHidden = hiddenItemIds?.has(item.id);
                            const isActionsOpen = expandedActionsId === item.id;
                            const typeInfo = ITEM_TYPES[item.type];
                            const itemColor = item.color || typeInfo?.defaultColor || '#64748b';
                            const itemTagNames = (item.tags || [])
                                .map((tId) => projectTags[tId]?.name)
                                .filter(Boolean);
                            const hasCoords = Boolean(
                                getItemFocusCoords
                                    ? getItemFocusCoords(item)
                                    : (item.lat != null && item.lng != null)
                            );

                            return (
                                <div
                                    key={item.id}
                                    className={cn(
                                        'rounded-xl border transition-all',
                                        isHidden
                                            ? 'bg-[var(--ds-surface-subtle)]/50 border-[var(--ds-border-subtle)] opacity-60'
                                            : 'bg-[var(--ds-surface-card)] border-[var(--ds-border-default)] hover:border-[var(--ds-border-hover)]',
                                        isActionsOpen && 'ring-1 ring-[var(--ds-brand-primary)]/70 opacity-100'
                                    )}
                                >
                                    <div className="flex items-center gap-2 p-2 md:py-1.5">
                                        {/* Toggle de Visibilidade Individual */}
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onToggleItemVisibility(item.id);
                                            }}
                                            className={cn(DS.button.iconSurface, 'w-8 h-8 md:w-7 md:h-7 shrink-0')}
                                            title={isHidden ? 'Mostrar item no mapa' : 'Ocultar item no mapa'}
                                            aria-label={isHidden ? 'Mostrar item no mapa' : 'Ocultar item no mapa'}
                                        >
                                            {isHidden ? <EyeOff size={ICON_SIZES.xs} /> : <Eye size={ICON_SIZES.xs} />}
                                        </button>

                                        {/* Corpo clicável: voa para o item no mapa */}
                                        <button
                                            type="button"
                                            onClick={() => handleFlyClick(item)}
                                            className="flex-1 flex items-center gap-2.5 min-w-0 text-left group py-0.5"
                                            title="Clique para voar até este item no mapa"
                                        >
                                            {/* Fundo padrão neutro + cor do usuário aplicada apenas ao ícone */}
                                            <div className="w-8 h-8 md:w-7 md:h-7 rounded-lg bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] flex items-center justify-center shrink-0">
                                                {renderTypeIcon(item.type, itemColor, ICON_SIZES.xs)}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-xs font-bold text-[var(--ds-text-primary)] truncate group-hover:text-[var(--ds-text-accent)] transition-colors">
                                                    {item.name || 'Sem nome'}
                                                </div>
                                                <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                    <span className="text-[11px] md:text-[10px] font-semibold text-[var(--ds-text-muted)]">
                                                        {SHORT_TYPE_LABELS[item.type] || item.type}
                                                    </span>
                                                    {itemTagNames.slice(0, 2).map((tagName) => (
                                                        <span
                                                            key={tagName}
                                                            className="text-[10px] md:text-[9px] font-bold px-1.5 py-0.5 md:py-0 rounded bg-[var(--ds-brand-soft-bg)] text-[var(--ds-text-accent)] truncate max-w-[100px]"
                                                        >
                                                            {tagName}
                                                        </span>
                                                    ))}
                                                    {itemTagNames.length > 2 && (
                                                        <span className="text-[10px] md:text-[9px] font-bold text-[var(--ds-text-muted)]">
                                                            +{itemTagNames.length - 2}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>

                                        {/* Botão Menu de Ações */}
                                        <button
                                            type="button"
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setExpandedActionsId((prev) => (prev === item.id ? null : item.id));
                                            }}
                                            className={cn(
                                                DS.button.iconSurface,
                                                'w-8 h-8 md:w-7 md:h-7 shrink-0',
                                                isActionsOpen && 'bg-[var(--ds-brand-primary)] hover:bg-[var(--ds-brand-primary-hover)] text-[var(--ds-brand-on-primary)] hover:text-[var(--ds-brand-on-primary)]'
                                            )}
                                            title="Ações do item"
                                            aria-label="Ações do item"
                                        >
                                            <MoreVertical size={ICON_SIZES.xs} />
                                        </button>
                                    </div>

                                    {/* BANDEJA EXPANSÍVEL DE AÇÕES DO ITEM (padronizada + cor uniforme, exceto Excluir) */}
                                    {isActionsOpen && (
                                        <div className="px-2.5 pb-2.5 pt-2 border-t border-[var(--ds-border-subtle)] flex flex-wrap gap-1.5 animate-in fade-in slide-in-from-top-1 duration-150">
                                            {hasCoords && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleFlyClick(item)}
                                                    className={cn(DS.button.selectableBase, 'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]', DS.button.selectableIdle)}
                                                >
                                                    <Crosshair size={ICON_SIZES.xs} />
                                                    <span>Voar</span>
                                                </button>
                                            )}

                                            {hasCoords && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleCopyCoords(e, item)}
                                                    className={cn(
                                                        DS.button.selectableBase,
                                                        'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]',
                                                        copiedItemId === item.id
                                                            ? 'bg-[var(--ds-success-bg)] border-[var(--ds-success-border)] text-[var(--ds-success-text)]'
                                                            : DS.button.selectableIdle
                                                    )}
                                                >
                                                    {copiedItemId === item.id ? (
                                                        <Check size={ICON_SIZES.xs} />
                                                    ) : (
                                                        <Copy size={ICON_SIZES.xs} />
                                                    )}
                                                    <span>{copiedItemId === item.id ? 'Copiado!' : 'Copiar Coords'}</span>
                                                </button>
                                            )}

                                            {hasCoords && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => handleOpenMaps(e, item)}
                                                    className={cn(DS.button.selectableBase, 'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]', DS.button.selectableIdle)}
                                                >
                                                    <Navigation size={ICON_SIZES.xs} />
                                                    <span>Maps</span>
                                                </button>
                                            )}

                                            {!item._readOnly && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => onOpenDetails && onOpenDetails(item.id)}
                                                        className={cn(DS.button.selectableBase, 'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]', DS.button.selectableIdle)}
                                                    >
                                                        <DoorOpen size={ICON_SIZES.xs} />
                                                        <span>Detalhes</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => onEditItem && onEditItem(item.id, item.name)}
                                                        className={cn(DS.button.selectableBase, 'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]', DS.button.selectableIdle)}
                                                    >
                                                        <Edit3 size={ICON_SIZES.xs} />
                                                        <span>Editar</span>
                                                    </button>

                                                    <button
                                                        type="button"
                                                        onClick={() => onDeleteItem && onDeleteItem(item.id)}
                                                        className={cn(
                                                            DS.button.selectableBase,
                                                            'px-3 py-1.5 text-xs gap-1.5 md:px-2.5 md:py-1 md:text-[11px]',
                                                            'bg-[var(--ds-error-bg)] border-[var(--ds-error-border)] text-[var(--ds-error-text)] hover:bg-[var(--ds-error-solid)] hover:text-white'
                                                        )}
                                                    >
                                                        <Trash2 size={ICON_SIZES.xs} />
                                                        <span>Excluir</span>
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        {visibleLimit < filteredItems.length && (
                            <button
                                type="button"
                                onClick={() => setVisibleLimit((prev) => prev + PAGE_SIZE)}
                                className={cn(DS.button.neutral, 'w-full py-2.5 text-xs')}
                            >
                                Carregar mais ({filteredItems.length - visibleLimit} restantes)
                            </button>
                        )}
                    </>
                )}
            </div>
        </div>
    );
};

export default MapExplorerPanel;
