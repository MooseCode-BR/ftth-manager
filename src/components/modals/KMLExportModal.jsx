/*
 * Esse modal (KMLExportModal) é um componente reutilizável projetado para exportar projetos para arquivos KML,
 * suportando exportação do projeto completo ou apenas dos itens visíveis na tela (filtros do Explorador).
 */

import React, { useState, useEffect, useMemo } from 'react';
import {
    X,
    CheckSquare,
    Square,
    Map as MapIcon,
    Download,
    Eye,
    Layers,
    SlidersHorizontal,
} from 'lucide-react';
import { DS, ICON_SIZES, cn } from '../../theme/designSystem';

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

const KMLExportModal = ({
    isOpen,
    onClose,
    projects = [],
    allItems = [],
    visibleItems = [],
    visibleProjectIds = [],
    selectedFilterTypes = [],
    selectedFilterTags = [],
    hiddenItemCount = 0,
    initialMode = null,
    onConfirm,
}) => {
    const [exportMode, setExportMode] = useState('FULL'); // 'FULL' | 'VISIBLE'
    const [selectedIds, setSelectedIds] = useState(new Set());

    const hasActiveMapFilters =
        selectedFilterTypes.length > 0 ||
        selectedFilterTags.length > 0 ||
        hiddenItemCount > 0;

    // Calcula contagem total e visível por projeto usando a mesma regra de pertencimento do downloadKML
    const projectStats = useMemo(() => {
        const stats = {};
        projects.forEach((p) => {
            stats[p.id] = { total: 0, visible: 0 };
        });

        const nodeProjectMap = new Map();
        allItems.forEach((i) => {
            if (!i.parentId && i.type !== 'CABLE' && i.type !== 'AREA') {
                nodeProjectMap.set(i.id, i._projectId);
            }
        });

        const visibleSet = new Set(visibleItems.map((i) => i.id));

        allItems.forEach((item) => {
            if (item.parentId) return;
            let ownerProjId = item._projectId;
            if (item.type === 'CABLE' && item.fromNode && nodeProjectMap.has(item.fromNode)) {
                ownerProjId = nodeProjectMap.get(item.fromNode);
            }
            if (!stats[ownerProjId]) return;
            stats[ownerProjId].total += 1;
            if (visibleSet.has(item.id)) {
                stats[ownerProjId].visible += 1;
            }
        });

        return stats;
    }, [projects, allItems, visibleItems]);

    // Inicializa modo e pré-seleção ao abrir o modal
    useEffect(() => {
        if (!isOpen) return;

        const nextMode = initialMode || (hasActiveMapFilters ? 'VISIBLE' : 'FULL');
        setExportMode(nextMode);

        if (nextMode === 'VISIBLE') {
            const preselected = projects
                .filter((p) => (projectStats[p.id]?.visible || 0) > 0)
                .map((p) => p.id);
            setSelectedIds(new Set(preselected));
        } else {
            setSelectedIds(new Set());
        }
    }, [isOpen, initialMode]); // eslint-disable-line react-hooks/exhaustive-deps

    // Ao alternar para modo VISIBLE, remove da seleção projetos com 0 itens visíveis
    const handleModeChange = (nextMode) => {
        setExportMode(nextMode);
        if (nextMode === 'VISIBLE') {
            setSelectedIds((prev) => {
                const next = new Set();
                prev.forEach((id) => {
                    if ((projectStats[id]?.visible || 0) > 0) next.add(id);
                });
                // Se ficou vazio mas há projetos visíveis disponíveis, pré-seleciona os disponíveis
                if (next.size === 0) {
                    projects.forEach((p) => {
                        if ((projectStats[p.id]?.visible || 0) > 0) next.add(p.id);
                    });
                }
                return next;
            });
        }
    };

    if (!isOpen) return null;

    const selectableProjects = exportMode === 'VISIBLE'
        ? projects.filter((p) => (projectStats[p.id]?.visible || 0) > 0)
        : projects;

    const toggleSelection = (id) => {
        if (exportMode === 'VISIBLE' && (projectStats[id]?.visible || 0) === 0) return;
        const newSet = new Set(selectedIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setSelectedIds(newSet);
    };

    const allSelected =
        selectableProjects.length > 0 &&
        selectableProjects.every((p) => selectedIds.has(p.id));

    const toggleAll = () => {
        if (allSelected) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(selectableProjects.map((p) => p.id)));
        }
    };

    const totalItemsToExport = Array.from(selectedIds).reduce((acc, id) => {
        const s = projectStats[id];
        if (!s) return acc;
        return acc + (exportMode === 'VISIBLE' ? s.visible : s.total);
    }, 0);

    const handleConfirm = () => {
        const selectedProjects = projects.filter((p) => selectedIds.has(p.id));
        if (selectedProjects.length === 0) return;
        const allowedItemIds = exportMode === 'VISIBLE'
            ? new Set(visibleItems.map((i) => i.id))
            : null;
        onConfirm(selectedProjects, {
            mode: exportMode,
            allowedItemIds,
            fileSuffix: exportMode === 'VISIBLE' ? '_filtrado' : '',
        });
    };

    const formatDate = (dateString) => {
        if (!dateString) return '';
        try {
            return new Date(dateString).toLocaleDateString('pt-BR');
        } catch {
            return dateString;
        }
    };

    const filterSummaryParts = [];
    if (selectedFilterTypes.length > 0) {
        filterSummaryParts.push(
            `Tipos: ${selectedFilterTypes.map((t) => SHORT_TYPE_LABELS[t] || t).join(', ')}`
        );
    }
    if (selectedFilterTags.length > 0) {
        filterSummaryParts.push(`Tags: ${selectedFilterTags.join(', ')}`);
    }
    if (hiddenItemCount > 0) {
        filterSummaryParts.push(`${hiddenItemCount} oculto${hiddenItemCount > 1 ? 's' : ''}`);
    }

    return (
        <div className={DS.modal.overlay} onClick={onClose}>
            <div
                className={cn(DS.modal.container, 'max-w-lg flex flex-col max-h-[88dvh]')}
                onClick={(e) => e.stopPropagation()}
            >
                {/* Cabeçalho */}
                <div className="px-5 py-4 border-b border-[var(--ds-border-default)] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center shrink-0">
                            <MapIcon size={ICON_SIZES.md} className="text-[var(--ds-text-accent)]" />
                        </div>
                        <div className="min-w-0">
                            <h2 className="text-base font-extrabold text-[var(--ds-text-primary)] truncate">
                                Exportar KML
                            </h2>
                            <p className={DS.text.muted}>
                                Compatível com Google Earth (apenas projetos pessoais)
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        className={DS.button.iconSurface}
                        onClick={onClose}
                        title="Fechar"
                        aria-label="Fechar"
                    >
                        <X size={ICON_SIZES.md} />
                    </button>
                </div>

                {/* Corpo */}
                <div className="p-5 overflow-y-auto flex-1 space-y-4 custom-scrollbar">
                    {/* Seletor de Modo: Projeto completo vs. Apenas visíveis na tela */}
                    <div className="space-y-2">
                        <span className={DS.text.label}>O que exportar</span>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                type="button"
                                onClick={() => handleModeChange('FULL')}
                                className={cn(
                                    DS.button.selectableBase,
                                    'py-2.5 px-3 text-xs',
                                    exportMode === 'FULL' ? DS.button.selectableActive : DS.button.selectableIdle
                                )}
                            >
                                <Layers size={ICON_SIZES.sm} className="shrink-0" />
                                <span>Projeto completo</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleModeChange('VISIBLE')}
                                className={cn(
                                    DS.button.selectableBase,
                                    'py-2.5 px-3 text-xs',
                                    exportMode === 'VISIBLE' ? DS.button.selectableActive : DS.button.selectableIdle
                                )}
                            >
                                <Eye size={ICON_SIZES.sm} className="shrink-0" />
                                <span>Apenas visíveis na tela</span>
                            </button>
                        </div>

                        {exportMode === 'VISIBLE' && (
                            <div className="px-3 py-2 rounded-lg bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] text-xs text-[var(--ds-text-secondary)] flex items-start gap-2">
                                <SlidersHorizontal size={14} className="text-[var(--ds-text-accent)] shrink-0 mt-0.5" />
                                <div className="min-w-0">
                                    {filterSummaryParts.length > 0 ? (
                                        <span>
                                            <strong>Filtros ativos:</strong> {filterSummaryParts.join(' • ')}
                                        </span>
                                    ) : (
                                        <span>
                                            Exportará todos os itens dos projetos atualmente visíveis no mapa.
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Lista de projetos pessoais */}
                    {projects && projects.length > 0 ? (
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between">
                                <span className={DS.text.label}>Projetos pessoais</span>
                                {selectableProjects.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={toggleAll}
                                        className="flex items-center gap-1.5 text-xs font-bold text-[var(--ds-text-secondary)] hover:text-[var(--ds-text-primary)] transition-colors"
                                    >
                                        {allSelected ? (
                                            <CheckSquare size={14} className="text-[var(--ds-text-accent)]" />
                                        ) : (
                                            <Square size={14} />
                                        )}
                                        <span>{allSelected ? 'Desmarcar todos' : 'Selecionar todos'}</span>
                                    </button>
                                )}
                            </div>

                            <div className="space-y-2 max-h-[38vh] overflow-y-auto pr-0.5 custom-scrollbar">
                                {projects.map((project) => {
                                    const stat = projectStats[project.id] || { total: 0, visible: 0 };
                                    const isProjectOnMap = visibleProjectIds.includes(project.id);
                                    const isDisabled = exportMode === 'VISIBLE' && stat.visible === 0;
                                    const isSelected = !isDisabled && selectedIds.has(project.id);

                                    return (
                                        <button
                                            key={project.id}
                                            type="button"
                                            disabled={isDisabled}
                                            onClick={() => toggleSelection(project.id)}
                                            className={cn(
                                                'w-full text-left p-3 rounded-xl border transition-all flex items-center gap-3',
                                                isDisabled
                                                    ? 'bg-[var(--ds-surface-subtle)]/50 border-[var(--ds-border-subtle)] opacity-55 cursor-not-allowed'
                                                    : isSelected
                                                        ? 'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-primary)] shadow-sm'
                                                        : 'bg-[var(--ds-surface-card)] border-[var(--ds-border-default)] hover:border-[var(--ds-border-hover)]'
                                            )}
                                        >
                                            <div className="shrink-0">
                                                {isSelected ? (
                                                    <CheckSquare size={18} className="text-[var(--ds-text-accent)]" />
                                                ) : (
                                                    <Square size={18} className="text-[var(--ds-text-muted)]" />
                                                )}
                                            </div>

                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-sm font-bold text-[var(--ds-text-primary)] truncate">
                                                        {project.name || 'Projeto sem nome'}
                                                    </span>

                                                    {exportMode === 'VISIBLE' ? (
                                                        <span
                                                            className={cn(
                                                                'text-[11px] font-bold px-2 py-0.5 rounded-full shrink-0',
                                                                stat.visible > 0
                                                                    ? 'bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)]'
                                                                    : 'bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)]'
                                                            )}
                                                        >
                                                            {stat.visible > 0
                                                                ? `${stat.visible} de ${stat.total} visíveis`
                                                                : isProjectOnMap
                                                                    ? '0 itens no filtro'
                                                                    : 'Oculto no mapa'}
                                                        </span>
                                                    ) : (
                                                        stat.total > 0 && (
                                                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-[var(--ds-surface-subtle)] text-[var(--ds-text-secondary)] shrink-0">
                                                                {stat.total} {stat.total === 1 ? 'item' : 'itens'}
                                                            </span>
                                                        )
                                                    )}
                                                </div>

                                                {(project.updatedAt || project.createdAt) && (
                                                    <span className={cn(DS.text.subtle, 'block mt-0.5')}>
                                                        {project.updatedAt
                                                            ? `Modificado em ${formatDate(project.updatedAt)}`
                                                            : `Criado em ${formatDate(project.createdAt)}`}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>

                            {exportMode === 'VISIBLE' && selectableProjects.length === 0 && (
                                <p className="text-xs text-[var(--ds-warning-text)] bg-[var(--ds-warning-bg)] border border-[var(--ds-warning-border)] rounded-lg px-3 py-2">
                                    Nenhum projeto pessoal possui itens visíveis no mapa com os filtros atuais. Ajuste os filtros ou mude para <strong>Projeto completo</strong>.
                                </p>
                            )}
                        </div>
                    ) : (
                        <div className="py-8 text-center text-sm text-[var(--ds-text-muted)]">
                            Nenhum projeto pessoal encontrado.
                        </div>
                    )}
                </div>

                {/* Rodapé */}
                <div className="px-5 py-3.5 border-t border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/50 flex items-center justify-end gap-2.5 shrink-0">
                    <button
                        type="button"
                        className={cn(DS.button.neutral, 'py-2.5 px-4 text-xs')}
                        onClick={onClose}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        className={cn(DS.button.primary, 'py-2.5 px-4 text-xs')}
                        onClick={handleConfirm}
                        disabled={selectedIds.size === 0}
                    >
                        <Download size={ICON_SIZES.sm} />
                        <span>
                            Baixar KML ({selectedIds.size}
                            {selectedIds.size > 0 && totalItemsToExport > 0
                                ? ` • ${totalItemsToExport} ${totalItemsToExport === 1 ? 'item' : 'itens'}`
                                : ''}
                            )
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default KMLExportModal;
