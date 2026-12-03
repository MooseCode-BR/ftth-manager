/*
 * Componentes, hooks e helpers compartilhados pelos painéis de detalhes
 * (BoxDetailPanel, PopDetailPanel, TowerDetailPanel e CableDetailPanel).
 * Estilizado integralmente com o Design System centralizado (Light + Dark).
 */

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    Trash2, Activity, ArrowRightLeft, Edit3, X, FileDown,
    ChevronDown, ChevronRight, Layers, Camera, FileText,
    GripVertical, Route, MoreVertical, Info, Plus, Lightbulb, LightbulbOff
} from 'lucide-react';

import { ABNT_COLORS, ITEM_TYPES } from '../../config/constants';
import { findConnection, getSignalInfo, isFiberLit, calculatePower } from '../../utils';
import { generateNodeReport } from '../../utils/pdfGenerator';
import { DS, ICON_SIZES, cn } from '../../theme/designSystem';

import AuditInfo from '../../components/AuditInfo';
import SignalModal from '../../components/modals/SignalModal';
import { ModalPortal, RightSubDrawer, hasOpenModals } from '../../components/ModalPortal';
import useDraftHistory, { DEFAULT_MAX_HISTORY } from '../../hooks/useDraftHistory';
import {
    DraftActionBar,
    ComparingOriginalBanner,
    UnsavedChangesModal,
    HistoryLimitModal,
} from '../../components/DraftActionBar';

const createEmptyDetailDraft = () => ({
    addedItems: {},
    itemOverrides: {},
    deletedItems: {},
    addedConnections: {},
    deletedConnections: {},
    labelOverrides: {},
    signalOverrides: {},
});

// ============================================================================
// HOOK COMPARTILHADO DE ESTADO E AÇÕES DOS PAINÉIS DE DETALHE
// ============================================================================

export const useDetailPanelState = ({
    item,
    items,
    connections,
    portLabels,
    signalNames,
    onEditRequest,
    onConfirmRequest,
    onAlertRequest,
    saveConnection,
    deleteConnectionDB,
    updateLabelDB,
    updateSignalDB,
    saveItem,
    deleteItemDB,
    pendingConn,
    setPendingConn,
    closeGuardRef,
    enableDraft = true,
}) => {
    const [collapsedGroups, setCollapsedGroups] = useState(new Set());
    const [expandedSections, setExpandedSections] = useState(new Set());
    const [viewMode, setViewMode] = useState('REPORT');
    const [draggedItem, setDraggedItem] = useState(null);
    const [signalModalConfig, setSignalModalConfig] = useState(null);
    const [portActionsExpanded, setPortActionsExpanded] = useState(new Set());
    const [renameModal, setRenameModal] = useState(null);
    const [isFullscreen, setIsFullscreen] = useState(false);
    const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

    // Modais de controle do rascunho transacional
    const [unsavedModalOpen, setUnsavedModalOpen] = useState(false);
    const [limitModalOpen, setLimitModalOpen] = useState(false);
    const pendingExitActionRef = useRef(null);

    // Motor genérico de histórico (até 200 alterações + aviso com opção de salvar)
    const history = useDraftHistory({
        initialBaseline: createEmptyDetailDraft(),
        maxHistory: DEFAULT_MAX_HISTORY,
        onLimitReached: () => setLimitModalOpen(true),
    });

    // --- Dados efetivos (sobreposição do rascunho ou baseline em modo Comparar) ---
    const activeDraft = history.activeSnapshot || createEmptyDetailDraft();

    const effectiveItems = useMemo(() => {
        const overrides = activeDraft.itemOverrides || {};
        const added = activeDraft.addedItems || {};
        const deleted = activeDraft.deletedItems || {};
        const hasOverrides = Object.keys(overrides).length > 0;
        const hasDeleted = Object.keys(deleted).length > 0;
        const addedList = Object.values(added);

        if (!hasOverrides && !hasDeleted && addedList.length === 0) return items;

        const base = items
            .filter((it) => !deleted[it.id])
            .map((it) => (overrides[it.id] ? { ...it, ...overrides[it.id] } : it));

        const existingIds = new Set(base.map((it) => it.id));
        addedList.forEach((newIt) => {
            if (!deleted[newIt.id] && !existingIds.has(newIt.id)) {
                base.push(overrides[newIt.id] ? { ...newIt, ...overrides[newIt.id] } : newIt);
            }
        });
        return base;
    }, [items, activeDraft.itemOverrides, activeDraft.addedItems, activeDraft.deletedItems]);

    const effectiveConnections = useMemo(() => {
        const deleted = activeDraft.deletedConnections || {};
        const added = activeDraft.addedConnections || {};
        const hasDeleted = Object.keys(deleted).length > 0;
        const addedList = Object.values(added);
        if (!hasDeleted && addedList.length === 0) return connections;

        const base = hasDeleted ? connections.filter((c) => !deleted[c.id]) : [...connections];
        const existingIds = new Set(base.map((c) => c.id));
        addedList.forEach((c) => {
            if (!existingIds.has(c.id)) base.push(c);
        });
        return base;
    }, [connections, activeDraft.deletedConnections, activeDraft.addedConnections]);

    const effectivePortLabels = useMemo(() => {
        const overrides = activeDraft.labelOverrides;
        if (!overrides || Object.keys(overrides).length === 0) return portLabels;
        return { ...portLabels, ...overrides };
    }, [portLabels, activeDraft.labelOverrides]);

    const effectiveSignalNames = useMemo(() => {
        const overrides = activeDraft.signalOverrides;
        if (!overrides || Object.keys(overrides).length === 0) return signalNames;
        const next = { ...signalNames };
        Object.entries(overrides).forEach(([k, entry]) => {
            next[k] = entry.config;
        });
        return next;
    }, [signalNames, activeDraft.signalOverrides]);

    // --- Wrappers transacionais (gravam no rascunho local em vez de ir direto ao Firebase) ---
    const draftSaveConnection = useCallback(
        (conn) => {
            if (history.isComparing) return;
            history.pushChange((prev) => {
                const nextDeleted = { ...prev.deletedConnections };
                delete nextDeleted[conn.id];
                return {
                    ...prev,
                    addedConnections: { ...prev.addedConnections, [conn.id]: conn },
                    deletedConnections: nextDeleted,
                };
            });
        },
        [history.isComparing, history.pushChange]
    );

    const draftDeleteConnection = useCallback(
        (connId) => {
            if (history.isComparing) return;
            history.pushChange((prev) => {
                if (prev.addedConnections[connId]) {
                    const nextAdded = { ...prev.addedConnections };
                    delete nextAdded[connId];
                    return { ...prev, addedConnections: nextAdded };
                }
                return {
                    ...prev,
                    deletedConnections: { ...prev.deletedConnections, [connId]: true },
                };
            });
        },
        [history.isComparing, history.pushChange]
    );

    const draftAddItem = useCallback(
        (newItem) => {
            if (history.isComparing || !newItem?.id) return;
            history.pushChange((prev) => {
                const nextDeleted = { ...prev.deletedItems };
                delete nextDeleted[newItem.id];
                return {
                    ...prev,
                    addedItems: { ...prev.addedItems, [newItem.id]: newItem },
                    deletedItems: nextDeleted,
                };
            });
        },
        [history.isComparing, history.pushChange]
    );

    const draftSaveItem = useCallback(
        (updatedItem) => {
            if (history.isComparing || !updatedItem?.id) return;
            history.pushChange((prev) => {
                if (prev.addedItems[updatedItem.id]) {
                    return {
                        ...prev,
                        addedItems: { ...prev.addedItems, [updatedItem.id]: updatedItem },
                    };
                }
                return {
                    ...prev,
                    itemOverrides: { ...prev.itemOverrides, [updatedItem.id]: updatedItem },
                };
            });
        },
        [history.isComparing, history.pushChange]
    );

    const draftDeleteInternalItem = useCallback(
        (targetId) => {
            if (history.isComparing || !targetId) return;
            onConfirmRequest(
                'Excluir Item',
                'Deseja realmente excluir este item e suas conexões?',
                () => {
                    history.pushChange((prev) => {
                        const nextAddedItems = { ...prev.addedItems };
                        const nextOverrides = { ...prev.itemOverrides };
                        const nextDeletedItems = { ...prev.deletedItems };

                        if (nextAddedItems[targetId]) {
                            delete nextAddedItems[targetId];
                        } else {
                            nextDeletedItems[targetId] = true;
                        }
                        delete nextOverrides[targetId];

                        // Remove conexões ligadas a este item no rascunho
                        const nextAddedConns = { ...prev.addedConnections };
                        const nextDeletedConns = { ...prev.deletedConnections };
                        Object.values(nextAddedConns).forEach((c) => {
                            if (c.fromId === targetId || c.toId === targetId) {
                                delete nextAddedConns[c.id];
                            }
                        });
                        connections.forEach((c) => {
                            if (c.fromId === targetId || c.toId === targetId) {
                                nextDeletedConns[c.id] = true;
                            }
                        });

                        return {
                            ...prev,
                            addedItems: nextAddedItems,
                            itemOverrides: nextOverrides,
                            deletedItems: nextDeletedItems,
                            addedConnections: nextAddedConns,
                            deletedConnections: nextDeletedConns,
                        };
                    });
                }
            );
        },
        [history.isComparing, history.pushChange, onConfirmRequest, connections]
    );

    const draftUpdateLabel = useCallback(
        (labelMap) => {
            if (!enableDraft) {
                updateLabelDB && updateLabelDB(labelMap);
                return;
            }
            if (history.isComparing || !labelMap) return;
            history.pushChange((prev) => ({
                ...prev,
                labelOverrides: { ...prev.labelOverrides, ...labelMap },
            }));
        },
        [enableDraft, updateLabelDB, history.isComparing, history.pushChange]
    );

    const draftUpdateSignal = useCallback(
        (signalMap, targetId) => {
            if (!enableDraft) {
                updateSignalDB && updateSignalDB(signalMap, targetId);
                return;
            }
            if (history.isComparing || !signalMap) return;
            history.pushChange((prev) => {
                const nextSignals = { ...prev.signalOverrides };
                Object.entries(signalMap).forEach(([k, config]) => {
                    nextSignals[k] = { config, targetId };
                });
                return { ...prev, signalOverrides: nextSignals };
            });
        },
        [enableDraft, updateSignalDB, history.isComparing, history.pushChange]
    );

    // --- Commit em lote das alterações pendentes no Firebase ---
    const commitDraft = useCallback(async () => {
        const draft = history.stateRef.current.present;
        if (!draft || !history.isDirty) return true;

        history.setIsSaving(true);
        try {
            const tasks = [];

            // 1. Novos itens criados no rascunho (ex.: Splitters, OLTs, DIOs)
            Object.values(draft.addedItems || {}).forEach((newIt) => {
                if (!draft.deletedItems?.[newIt.id] && saveItem) {
                    tasks.push(Promise.resolve(saveItem(newIt)));
                }
            });

            // 2. Itens existentes editados (posição, rotação, ordem, slots/cards, duplex)
            Object.values(draft.itemOverrides || {}).forEach((updatedIt) => {
                if (!draft.deletedItems?.[updatedIt.id] && saveItem) {
                    tasks.push(Promise.resolve(saveItem(updatedIt)));
                }
            });

            // 3. Conexões removidas
            Object.keys(draft.deletedConnections || {}).forEach((connId) => {
                if (deleteConnectionDB) tasks.push(Promise.resolve(deleteConnectionDB(connId)));
            });

            // 4. Itens internos removidos
            Object.keys(draft.deletedItems || {}).forEach((itemId) => {
                if (deleteItemDB) tasks.push(Promise.resolve(deleteItemDB(itemId)));
            });

            // 5. Conexões adicionadas
            Object.values(draft.addedConnections || {}).forEach((conn) => {
                if (saveConnection) tasks.push(Promise.resolve(saveConnection(conn)));
            });

            const labelEntries = draft.labelOverrides || {};
            if (Object.keys(labelEntries).length > 0 && updateLabelDB) {
                tasks.push(Promise.resolve(updateLabelDB(labelEntries)));
            }

            Object.entries(draft.signalOverrides || {}).forEach(([uniqueKey, entry]) => {
                if (updateSignalDB) {
                    tasks.push(Promise.resolve(updateSignalDB({ [uniqueKey]: entry.config }, entry.targetId)));
                }
            });

            await Promise.all(tasks);
            history.resetSession(createEmptyDetailDraft());
            setLimitModalOpen(false);
            return true;
        } catch (error) {
            console.error('Erro ao salvar alterações do painel:', error);
            if (onAlertRequest) {
                onAlertRequest('Erro ao salvar', 'Não foi possível salvar todas as alterações. Tente novamente.');
            }
            return false;
        } finally {
            history.setIsSaving(false);
        }
    }, [
        history,
        saveItem,
        deleteItemDB,
        deleteConnectionDB,
        saveConnection,
        updateLabelDB,
        updateSignalDB,
        onAlertRequest,
    ]);

    const requestReset = useCallback(() => {
        if (!history.hasHistory || history.isSaving) return;
        onConfirmRequest(
            'Redefinir Alterações',
            'Tem certeza que deseja redefinir? Todas as alterações feitas desde o último salvamento serão descartadas.',
            () => {
                history.resetToBaseline();
                setPendingConn && setPendingConn(null);
            }
        );
    }, [history, onConfirmRequest, setPendingConn]);

    // Guarda de saída: intercepta X, Esc, Voltar nativo e troca de item no mapa
    const requestClose = useCallback(
        (proceedFn) => {
            if (!history.isDirty) {
                proceedFn && proceedFn();
                return;
            }
            pendingExitActionRef.current = proceedFn;
            setUnsavedModalOpen(true);
        },
        [history.isDirty]
    );

    const handleSaveAndExit = useCallback(async () => {
        const ok = await commitDraft();
        if (ok) {
            setUnsavedModalOpen(false);
            const fn = pendingExitActionRef.current;
            pendingExitActionRef.current = null;
            fn && fn();
        }
    }, [commitDraft]);

    const handleDiscardAndExit = useCallback(() => {
        history.resetToBaseline();
        setUnsavedModalOpen(false);
        setPendingConn && setPendingConn(null);
        const fn = pendingExitActionRef.current;
        pendingExitActionRef.current = null;
        fn && fn();
    }, [history, setPendingConn]);

    const handleCancelExit = useCallback(() => {
        setUnsavedModalOpen(false);
        pendingExitActionRef.current = null;
    }, []);

    // Registra a guarda no ref compartilhado com o App (para botão Voltar nativo e clique em outro nó no mapa)
    useEffect(() => {
        if (!closeGuardRef) return undefined;
        closeGuardRef.current = requestClose;
        return () => {
            if (closeGuardRef.current === requestClose) {
                closeGuardRef.current = null;
            }
        };
    }, [closeGuardRef, requestClose]);

    // Atalhos de teclado no desktop (Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z, Ctrl+S)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (hasOpenModals()) return;
            const tag = e.target?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || e.target?.isContentEditable) return;

            const isMod = e.ctrlKey || e.metaKey;
            if (!isMod) return;
            const key = e.key.toLowerCase();

            if (key === 'z' && !e.shiftKey) {
                if (history.canUndo) {
                    e.preventDefault();
                    history.undo();
                }
            } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
                if (history.canRedo) {
                    e.preventDefault();
                    history.redo();
                }
            } else if (key === 's') {
                if (history.isDirty && !history.isSaving) {
                    e.preventDefault();
                    commitDraft();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [history.canUndo, history.canRedo, history.isDirty, history.isSaving, history.undo, history.redo, commitDraft]);

    // Inicializa todos os grupos como colapsados e limpa rascunho ao trocar o item aberto
    useEffect(() => {
        if (!item) return;

        const allIds = new Set();
        const devs = items.filter((i) => i.parentId === item.id);
        devs.forEach((d) => {
            allIds.add(d.id);
            if (d.type === 'OLT') {
                if (d.uplinkCount > 0) allIds.add(`uplink-${d.id}`);
                d.interfaces?.forEach((_, idx) => allIds.add(`iface-${d.id}-${idx}`));
            }
            if (d.type === 'DIO') {
                d.cards?.forEach((_, cIdx) => allIds.add(`dio-${d.id}-card-${cIdx}`));
            }
        });

        const cabs = items.filter(
            (i) => (i.fromNode === item.id || i.toNode === item.id) && i.type === 'CABLE'
        );
        cabs.forEach((c) => allIds.add(c.id));

        setCollapsedGroups(allIds);
        setExpandedSections(new Set()); // Todas as seções (Ativos, DIO, Splitters, Cabos) iniciam recolhidas
        setViewMode('REPORT');
        setIsFullscreen(false);
        history.resetSession(createEmptyDetailDraft());
        setUnsavedModalOpen(false);
        setLimitModalOpen(false);
        pendingExitActionRef.current = null;
    }, [item?.id]);

    const toggleCollapse = (id) => {
        setCollapsedGroups((prev) => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const toggleSection = (sectionKey) => {
        setExpandedSections((prev) => {
            const next = new Set(prev);
            if (next.has(sectionKey)) next.delete(sectionKey);
            else next.add(sectionKey);
            return next;
        });
    };

    const togglePortActions = (key) => {
        setPortActionsExpanded((prev) => {
            const next = new Set(prev);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });
    };

    const openRenameModal = (title, current, onSave) => {
        setRenameModal({ title, current, onSave });
    };

    const handleFullscreenChange = (next) => {
        setIsFullscreen(next);
        if (next) setViewMode('CONNECTION');
    };

    const handleDownloadReport = () => {
        if (!item) return;
        onConfirmRequest(
            'Baixar Relatório',
            'Deseja gerar e baixar o relatório em PDF deste item?',
            async () => {
                setIsGeneratingPdf(true);
                try {
                    await generateNodeReport(item, items);
                } catch (error) {
                    console.error('Erro ao gerar PDF:', error);
                    if (onAlertRequest) {
                        onAlertRequest('Erro', 'Falha ao gerar o relatório PDF. Tente novamente.');
                    } else {
                        alert('Erro ao gerar relatório.');
                    }
                } finally {
                    setIsGeneratingPdf(false);
                }
            }
        );
    };

    const disconnect = (connId) => {
        if (history.isComparing) return;
        onConfirmRequest(
            'Remover Conexão',
            'Deseja realmente remover esta conexão?',
            () => draftDeleteConnection(connId)
        );
    };

    const handleConnect = (tId, p, s) => {
        if (history.isComparing) return;
        if (pendingConn) {
            if (pendingConn.id === tId && pendingConn.port === p && pendingConn.side === s) {
                setPendingConn(null);
                return;
            }
            if (
                findConnection(effectiveConnections, pendingConn.id, pendingConn.port, pendingConn.side) ||
                findConnection(effectiveConnections, tId, p, s)
            ) {
                onAlertRequest('Ocupada', 'Porta já conectada.');
                return;
            }
            const sItem = effectiveItems.find((i) => i.id === pendingConn.id);
            const tItem = effectiveItems.find((i) => i.id === tId);
            const type =
                sItem?.parentId === item?.id && tItem?.parentId === item?.id ? 'PATCH' : 'FUSION';

            draftSaveConnection({
                id: Date.now().toString(),
                type,
                fromId: pendingConn.id,
                fromPort: pendingConn.port,
                fromSide: pendingConn.side,
                toId: tId,
                toPort: p,
                toSide: s,
            });
            setPendingConn(null);
        } else {
            if (findConnection(effectiveConnections, tId, p, s)) {
                onAlertRequest('Ocupada', 'Porta já conectada.');
                return;
            }
            const target = effectiveItems.find((i) => i.id === tId);
            setPendingConn({ id: tId, port: p, side: s, name: target?.name || '' });
        }
    };

    const updatePortLabel = (key, current) => {
        if (history.isComparing) return;
        openRenameModal('Renomear Porta', current, (val) => draftUpdateLabel({ [key]: val }));
    };

    const handleSignalEdit = (targetId, portIndex, side) => {
        if (history.isComparing) return;
        const uniqueKey = `${targetId}-${portIndex}`;
        let upstreamSignals = [];
        const target = effectiveItems.find((i) => i.id === targetId);

        // Pre-popula visited com a própria porta para evitar que o sinal local faça eco de volta como upstream
        const selfVisited = new Set([`${targetId}-${portIndex}-${side}`]);
        if (target?.type === 'CABLE') {
            selfVisited.add(`${targetId}-${portIndex}-A`);
            selfVisited.add(`${targetId}-${portIndex}-B`);
        }

        if (target?.type === 'SPLITTER' && portIndex !== 0 && portIndex !== '0') {
            upstreamSignals = getSignalInfo(
                effectiveItems,
                effectiveConnections,
                effectivePortLabels,
                effectiveSignalNames,
                targetId,
                0,
                'A',
                new Set(selfVisited)
            );
        } else {
            const conn = findConnection(effectiveConnections, targetId, portIndex, side);
            if (conn) {
                const isT = conn.toId === targetId;
                upstreamSignals = getSignalInfo(
                    effectiveItems,
                    effectiveConnections,
                    effectivePortLabels,
                    effectiveSignalNames,
                    isT ? conn.fromId : conn.toId,
                    isT ? conn.fromPort : conn.toPort,
                    isT ? conn.fromSide : conn.toSide,
                    new Set(selfVisited)
                );
            }
        }

        const currentConfig = effectiveSignalNames[uniqueKey];
        setSignalModalConfig({
            portKey: uniqueKey,
            initialConfig: currentConfig,
            upstreamSignals,
            onSave: (newConfig) => draftUpdateSignal({ [uniqueKey]: newConfig }, targetId),
            onClose: () => setSignalModalConfig(null),
        });
    };

    const renameDevice = (id, currentName) => onEditRequest(id, currentName);

    const onDragStart = (e, it) => {
        if (history.isComparing) return;
        setDraggedItem(it);
        e.dataTransfer.effectAllowed = 'move';
    };

    const onDrop = (e, targetIndex, list) => {
        e.preventDefault();
        if (history.isComparing || !draggedItem) return;
        const oldIndex = list.findIndex((i) => i.id === draggedItem.id);
        if (oldIndex === targetIndex) return;
        const newList = [...list];
        newList.splice(oldIndex, 1);
        newList.splice(targetIndex, 0, draggedItem);
        history.pushChange((prev) => {
            const nextOverrides = { ...prev.itemOverrides };
            newList.forEach((it, idx) => {
                if (it.order !== idx) {
                    nextOverrides[it.id] = { ...(nextOverrides[it.id] || it), order: idx };
                }
            });
            return { ...prev, itemOverrides: nextOverrides };
        });
        setDraggedItem(null);
    };

    return {
        collapsedGroups,
        toggleCollapse,
        expandedSections,
        toggleSection,
        viewMode,
        setViewMode,
        signalModalConfig,
        setSignalModalConfig,
        portActionsExpanded,
        togglePortActions,
        renameModal,
        setRenameModal,
        openRenameModal,
        isFullscreen,
        handleFullscreenChange,
        isGeneratingPdf,
        handleDownloadReport,
        disconnect,
        handleConnect,
        updatePortLabel,
        handleSignalEdit,
        renameDevice,
        onDragStart,
        onDrop,
        // Estado e controles do rascunho transacional
        effectiveItems,
        effectiveConnections,
        effectivePortLabels,
        effectiveSignalNames,
        draftSaveConnection,
        draftDeleteConnection,
        draftAddItem,
        draftSaveItem,
        draftDeleteInternalItem,
        draftUpdateLabel,
        draftUpdateSignal,
        history,
        commitDraft,
        requestReset,
        requestClose,
        unsavedModalOpen,
        handleSaveAndExit,
        handleDiscardAndExit,
        handleCancelExit,
        limitModalOpen,
        setLimitModalOpen,
    };
};

// ============================================================================
// MINI-MODAL DE RENOMEAÇÃO (COM DESIGN SYSTEM)
// ============================================================================

export const RenameModal = ({ modal, onClose }) => {
    const isOpen = Boolean(modal);
    const snapshotRef = useRef(modal || { title: 'Editar', current: '' });
    if (isOpen && modal) {
        snapshotRef.current = modal;
    }

    const activeModal = snapshotRef.current || { title: 'Editar', current: '' };
    const [val, setVal] = useState(activeModal.current || '');

    useEffect(() => {
        if (isOpen && modal) {
            setVal(modal.current || '');
        }
    }, [isOpen, modal]);

    const save = () => {
        if (val.trim() && activeModal.onSave) {
            activeModal.onSave(val.trim());
            onClose();
        }
    };

    return (
        <RightSubDrawer isOpen={isOpen} onClose={onClose} onConfirm={save}>
            {/* Cabeçalho padronizado */}
            <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                <div className={DS.card.accentBar} />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                            <Edit3 size={ICON_SIZES.md} />
                        </div>
                        <div className="min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                Edição
                            </span>
                            <h3 className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate">
                                {activeModal.title || 'Editar'}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className={DS.button.iconSurface}
                        title="Fechar"
                        aria-label="Fechar"
                    >
                        <X size={ICON_SIZES.lg} />
                    </button>
                </div>
            </div>

            {/* Corpo */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm">
                    <label className={cn(DS.text.label, 'block mb-1.5')}>Nome / Identificação</label>
                    <input
                        autoFocus
                        className={DS.input.base}
                        value={val}
                        onChange={(e) => setVal(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                                e.preventDefault();
                                save();
                            }
                        }}
                    />
                </div>
            </div>

            {/* Rodapé fixo */}
            <div className="shrink-0 px-4 py-3 bg-[var(--ds-surface-card)] border-t border-[var(--ds-border-default)] flex items-center gap-2.5">
                <button
                    type="button"
                    onClick={onClose}
                    className={cn(DS.button.neutral, 'flex-1 py-2.5 text-xs')}
                >
                    Cancelar
                </button>
                <button
                    type="button"
                    onClick={save}
                    className={cn(DS.button.primary, 'flex-1 py-2.5 text-xs')}
                >
                    Salvar
                </button>
            </div>
        </RightSubDrawer>
    );
};

// ============================================================================
// CABEÇALHO UNIFICADO DOS PAINÉIS DE DETALHE (RESPONSIVO + DESIGN SYSTEM)
// - Em telas estreitas, drawer ou quando o nome é longo: agrupa ações em dropdown
// - Em telas amplas: exibe ícones que expandem o rótulo suavemente no hover
// ============================================================================

export const DetailHeader = ({
    item,
    typeBadge = null,
    isFullscreen = false,
    viewMode = 'REPORT',
    setViewMode = null,
    showTabs = true,
    showReport = true,
    showNotes = true,
    compactActions = false,
    isGeneratingPdf = false,
    onEditRequest,
    onOpenNotes,
    onOpenPhotos,
    onDownloadReport,
    onDelete,
    onClose,
}) => {
    const TypeIcon = ITEM_TYPES[item.type]?.icon;
    const hasNotes = Boolean(item.notes && item.notes.trim().length > 0);
    const hasPhotos = Boolean(item.photos && item.photos.length > 0);

    const [isMenuOpen, setIsMenuOpen] = useState(false);
    const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
    const [shouldCollapseToMenu, setShouldCollapseToMenu] = useState(compactActions);

    const headerRowRef = useRef(null);
    const titleMeasureRef = useRef(null);
    const menuRef = useRef(null);

    // Detecta automaticamente se há espaço suficiente para os botões sem invadir o nome do item
    useEffect(() => {
        if (compactActions) {
            setShouldCollapseToMenu(true);
            return;
        }

        const evaluateLayout = () => {
            const rowWidth = headerRowRef.current?.clientWidth || 0;
            const titleNaturalWidth = titleMeasureRef.current?.scrollWidth || 0;
            const actionCount = showReport ? 6 : 5;
            // Largura estimada: ícone esquerdo + título real + margem + botões (ícone) + margem para expansão no hover + botão fechar
            const requiredWidth = 56 + titleNaturalWidth + 32 + actionCount * 44 + 115 + 48;
            setShouldCollapseToMenu(rowWidth < 640 || rowWidth < requiredWidth);
        };

        evaluateLayout();

        let observer;
        if (typeof ResizeObserver !== 'undefined' && headerRowRef.current) {
            observer = new ResizeObserver(evaluateLayout);
            observer.observe(headerRowRef.current);
        }
        window.addEventListener('resize', evaluateLayout);

        return () => {
            if (observer) observer.disconnect();
            window.removeEventListener('resize', evaluateLayout);
        };
    }, [compactActions, item?.name, showReport]);

    // Fecha o menu dropdown ao clicar fora ou pressionar ESC
    useEffect(() => {
        if (!isMenuOpen) return;
        const handleClickOutside = (e) => {
            if (menuRef.current && !menuRef.current.contains(e.target)) {
                setIsMenuOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (hasOpenModals()) return;
            if (e.key === 'Escape') setIsMenuOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isMenuOpen]);

    // Fecha menu/modal de informações ao trocar de item
    useEffect(() => {
        setIsMenuOpen(false);
        setIsInfoModalOpen(false);
    }, [item?.id]);

    const useMenu = compactActions || shouldCollapseToMenu;

    const handleActionFromMenu = (fn) => {
        setIsMenuOpen(false);
        fn();
    };

    return (
        <>
            <div
                className={cn(
                    'shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)] transition-all duration-300 relative z-20',
                    isFullscreen ? 'max-h-0 opacity-0 overflow-hidden pointer-events-none border-b-0' : 'max-h-[320px] opacity-100'
                )}
            >
                {/* Faixa superior dourada da identidade visual */}
                <div className={DS.card.accentBar} />

                <div className="px-4 sm:px-6 pt-3.5 pb-3 space-y-3">
                    {/* Linha principal: Ícone + Título + Ações */}
                    <div ref={headerRowRef} className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                {TypeIcon && <TypeIcon size={ICON_SIZES.md} />}
                            </div>

                            <div className="min-w-0 flex-1 relative">
                                {typeBadge && (
                                    <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                        {typeBadge}
                                    </span>
                                )}
                                <h2
                                    className="text-base sm:text-lg font-black tracking-tight text-[var(--ds-text-primary)] truncate"
                                    title={item.name}
                                >
                                    {item.name}
                                </h2>
                                {/* Medidor invisível para saber a largura real do nome sem truncamento */}
                                <span
                                    ref={titleMeasureRef}
                                    aria-hidden="true"
                                    className="invisible pointer-events-none fixed whitespace-nowrap text-base sm:text-lg font-black tracking-tight"
                                >
                                    {item.name}
                                </span>
                            </div>
                        </div>

                        {/* Controles à direita */}
                        <div className="flex items-center gap-1.5 shrink-0">
                            {useMenu ? (
                                /* Modo compacto (Celular, Drawer ou título longo): Dropdown com todas as ações */
                                <div ref={menuRef} className={DS.dropdown.wrapper}>
                                    <button
                                        type="button"
                                        onClick={() => setIsMenuOpen((prev) => !prev)}
                                        className={cn(
                                            DS.button.iconSurface,
                                            isMenuOpen && 'border border-[var(--ds-brand-primary)] text-[var(--ds-text-accent)]'
                                        )}
                                        title="Mais ações"
                                        aria-label="Mais ações"
                                        aria-expanded={isMenuOpen}
                                        aria-haspopup="menu"
                                    >
                                        <MoreVertical size={ICON_SIZES.md} />
                                    </button>

                                    {isMenuOpen && (
                                        <div className={DS.dropdown.panel} role="menu">
                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => handleActionFromMenu(() => setIsInfoModalOpen(true))}
                                                className={DS.dropdown.item}
                                            >
                                                <Info size={ICON_SIZES.sm} className="text-[var(--ds-text-accent)] shrink-0" />
                                                <span>Informações</span>
                                            </button>

                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => handleActionFromMenu(() => onEditRequest(item.id, item.name))}
                                                className={DS.dropdown.item}
                                            >
                                                <Edit3 size={ICON_SIZES.sm} className="text-[var(--ds-text-muted)] shrink-0" />
                                                <span>Editar</span>
                                            </button>

                                            {showNotes && (
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => handleActionFromMenu(() => onOpenNotes(item))}
                                                    className={cn(DS.dropdown.item, hasNotes && DS.dropdown.itemActive)}
                                                >
                                                    <FileText size={ICON_SIZES.sm} className="shrink-0" />
                                                    <span>Notas</span>
                                                </button>
                                            )}

                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() => handleActionFromMenu(() => onOpenPhotos(item))}
                                                className={cn(DS.dropdown.item, hasPhotos && DS.dropdown.itemActive)}
                                            >
                                                <Camera size={ICON_SIZES.sm} className="shrink-0" />
                                                <span>
                                                    Fotos {item.photos?.length > 0 && `(${item.photos.length})`}
                                                </span>
                                            </button>

                                            {showReport && (
                                                <button
                                                    type="button"
                                                    role="menuitem"
                                                    disabled={isGeneratingPdf}
                                                    onClick={() => handleActionFromMenu(onDownloadReport)}
                                                    className={DS.dropdown.item}
                                                >
                                                    {isGeneratingPdf ? (
                                                        <div className="w-4 h-4 border-2 border-[var(--ds-text-primary)] border-t-transparent rounded-full animate-spin shrink-0" />
                                                    ) : (
                                                        <FileDown size={ICON_SIZES.sm} className="text-[var(--ds-text-muted)] shrink-0" />
                                                    )}
                                                    <span>Relatório</span>
                                                </button>
                                            )}

                                            <div className={DS.dropdown.divider} />

                                            <button
                                                type="button"
                                                role="menuitem"
                                                onClick={() =>
                                                    handleActionFromMenu(() => {
                                                        onDelete(item.id);
                                                        onClose();
                                                    })
                                                }
                                                className={DS.dropdown.itemDanger}
                                            >
                                                <Trash2 size={ICON_SIZES.sm} className="shrink-0" />
                                                <span>Excluir</span>
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ) : (
                                /* Modo amplo (Desktop / Tela cheia): Ícones que expandem o rótulo no hover */
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setIsInfoModalOpen(true)}
                                        className={cn(DS.button.hoverExpandBase, DS.button.hoverExpandIdle)}
                                        title="Informações"
                                        aria-label="Informações"
                                    >
                                        <Info size={ICON_SIZES.sm} className="shrink-0" />
                                        <span className={DS.button.hoverExpandLabel}>Informações</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={() => onEditRequest(item.id, item.name)}
                                        className={cn(DS.button.hoverExpandBase, DS.button.hoverExpandIdle)}
                                        title="Editar"
                                        aria-label="Editar"
                                    >
                                        <Edit3 size={ICON_SIZES.sm} className="shrink-0" />
                                        <span className={DS.button.hoverExpandLabel}>Editar</span>
                                    </button>

                                    {showNotes && (
                                        <button
                                            type="button"
                                            onClick={() => onOpenNotes(item)}
                                            className={cn(
                                                DS.button.hoverExpandBase,
                                                hasNotes ? DS.button.hoverExpandActive : DS.button.hoverExpandIdle
                                            )}
                                            title="Notas"
                                            aria-label="Notas"
                                        >
                                            <FileText size={ICON_SIZES.sm} className="shrink-0" />
                                            <span className={DS.button.hoverExpandLabel}>Notas</span>
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => onOpenPhotos(item)}
                                        className={cn(
                                            DS.button.hoverExpandBase,
                                            hasPhotos ? DS.button.hoverExpandActive : DS.button.hoverExpandIdle
                                        )}
                                        title="Fotos"
                                        aria-label="Fotos"
                                    >
                                        <Camera size={ICON_SIZES.sm} className="shrink-0" />
                                        <span className={DS.button.hoverExpandLabel}>
                                            Fotos {item.photos?.length > 0 && `(${item.photos.length})`}
                                        </span>
                                    </button>

                                    {showReport && (
                                        <button
                                            type="button"
                                            onClick={onDownloadReport}
                                            disabled={isGeneratingPdf}
                                            className={cn(DS.button.hoverExpandBase, DS.button.hoverExpandIdle)}
                                            title="Relatório PDF"
                                            aria-label="Relatório"
                                        >
                                            {isGeneratingPdf ? (
                                                <div className="w-4 h-4 border-2 border-[var(--ds-text-primary)] border-t-transparent rounded-full animate-spin shrink-0" />
                                            ) : (
                                                <FileDown size={ICON_SIZES.sm} className="shrink-0" />
                                            )}
                                            <span className={DS.button.hoverExpandLabel}>Relatório</span>
                                        </button>
                                    )}

                                    <button
                                        type="button"
                                        onClick={() => {
                                            onDelete(item.id);
                                            onClose();
                                        }}
                                        className={cn(DS.button.hoverExpandBase, DS.button.hoverExpandDanger)}
                                        title="Excluir Item"
                                        aria-label="Excluir"
                                    >
                                        <Trash2 size={ICON_SIZES.sm} className="shrink-0" />
                                        <span className={DS.button.hoverExpandLabel}>Excluir</span>
                                    </button>
                                </>
                            )}

                            {/* Botão Fechar sempre visível na extrema direita */}
                            <button
                                type="button"
                                onClick={onClose}
                                className={DS.button.iconSurface}
                                title="Fechar"
                                aria-label="Fechar"
                            >
                                <X size={ICON_SIZES.lg} />
                            </button>
                        </div>
                    </div>

                    {/* Abas de Navegação (Equipamentos / Conexões) */}
                    {showTabs && setViewMode && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                            <button
                                type="button"
                                onClick={() => setViewMode('REPORT')}
                                className={cn(
                                    DS.button.selectableBase,
                                    'py-2',
                                    viewMode === 'REPORT' ? DS.button.selectableActive : DS.button.selectableIdle
                                )}
                            >
                                <Layers size={ICON_SIZES.sm} />
                                <span>Lista</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setViewMode('CONNECTION')}
                                className={cn(
                                    DS.button.selectableBase,
                                    'py-2',
                                    viewMode === 'CONNECTION' ? DS.button.selectableActive : DS.button.selectableIdle
                                )}
                            >
                                <ArrowRightLeft size={ICON_SIZES.sm} />
                                <span>Conexões</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Sub-drawer lateral direito de Informações (entrada e saída animadas via RightSubDrawer) */}
            <RightSubDrawer isOpen={isInfoModalOpen} onClose={() => setIsInfoModalOpen(false)}>
                {/* Cabeçalho padronizado */}
                <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                    <div className={DS.card.accentBar} />
                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                <Info size={ICON_SIZES.md} />
                            </div>
                            <div className="min-w-0">
                                <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                    {typeBadge || ITEM_TYPES[item.type]?.label || item.type}
                                </span>
                                <h3 className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate">
                                    Informações
                                </h3>
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => setIsInfoModalOpen(false)}
                            className={DS.button.iconSurface}
                            title="Fechar"
                            aria-label="Fechar informações"
                        >
                            <X size={ICON_SIZES.lg} />
                        </button>
                    </div>
                </div>

                {/* Corpo rolável */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                    {/* Card de Identificação */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-4 space-y-3 shadow-sm">
                        <div>
                            <span className={DS.text.label}>Identificação</span>
                            <p className="text-sm font-bold text-[var(--ds-text-primary)] mt-1 break-words">
                                {item.name}
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[var(--ds-border-default)]">
                            <div>
                                <span className={DS.text.label}>Tipo</span>
                                <p className="text-xs font-bold text-[var(--ds-text-primary)] mt-0.5">
                                    {ITEM_TYPES[item.type]?.label || item.type}
                                </p>
                            </div>

                            {item.ports > 0 && (
                                <div>
                                    <span className={DS.text.label}>
                                        {item.type === 'CABLE' ? 'Fibras' : 'Portas'}
                                    </span>
                                    <p className="text-xs font-bold font-mono text-[var(--ds-text-primary)] mt-0.5">
                                        {item.ports}
                                    </p>
                                </div>
                            )}
                        </div>

                        {typeof item.lat === 'number' && typeof item.lng === 'number' && (
                            <div className="pt-3 border-t border-[var(--ds-border-default)]">
                                <span className={DS.text.label}>Coordenadas</span>
                                <p className="text-xs font-mono font-semibold text-[var(--ds-text-secondary)] mt-0.5 select-all">
                                    {item.lat.toFixed(6)}, {item.lng.toFixed(6)}
                                </p>
                            </div>
                        )}
                    </div>

                    {/* Card de Histórico / Auditoria */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-4 space-y-3 shadow-sm">
                        <span className={DS.text.label}>Histórico</span>
                        <AuditInfo
                            createdBy={item.createdBy}
                            createdAt={item.createdAt}
                            modifiedBy={item.modifiedBy}
                            modifiedAt={item.modifiedAt}
                            mode="inline"
                        />
                    </div>
                </div>
            </RightSubDrawer>
        </>
    );
};

// ============================================================================
// ESTADO COMPARTILHADO DE PREVIEW DE REORDENAÇÃO (ANIMAÇÃO DE EMPURRÃO NA LISTA)
// ============================================================================

const listDragListeners = new Set();
let listDragState = { activeId: null, fromIndex: -1, overIndex: -1, listKey: null };

const setListDragState = (next) => {
    listDragState = next;
    listDragListeners.forEach((fn) => fn(listDragState));
};

const useListDragPreview = () => {
    const [dragPreview, setDragPreview] = useState(listDragState);
    useEffect(() => {
        listDragListeners.add(setDragPreview);
        return () => listDragListeners.delete(setDragPreview);
    }, []);
    return dragPreview;
};

// ============================================================================
// GRUPO COLAPSÁVEL COM DRAG & DROP (EQUIPAMENTOS E CABOS)
// ============================================================================

export const CollapsibleGroup = ({
    title,
    itemId,
    icon: Icon,
    children,
    extraAction,
    customColor,
    collapsedGroups,
    toggleCollapse,
    pendingConn,
    onDragStart,
    onDrop,
    index,
    list,
    className = '',
    onEdit,
    onDelete,
    auditData,
}) => {
    const isCollapsed = collapsedGroups.has(itemId);
    const dragPreview = useListDragPreview();

    const listKey = Array.isArray(list) ? list.map((x) => x.id).join('|') : null;
    const isSameList = Boolean(dragPreview.activeId && listKey && dragPreview.listKey === listKey);
    const isBeingDragged = isSameList && dragPreview.activeId === itemId;

    const fromIdx = dragPreview.fromIndex;
    const overIdx = dragPreview.overIndex;

    const isPushedDown =
        isSameList && !isBeingDragged && overIdx !== -1 && overIdx < fromIdx && index >= overIdx && index < fromIdx;
    const isPushedUp =
        isSameList && !isBeingDragged && overIdx !== -1 && overIdx > fromIdx && index > fromIdx && index <= overIdx;
    const showTopDropLine = isSameList && overIdx === index && overIdx < fromIdx;
    const showBottomDropLine = isSameList && overIdx === index && overIdx > fromIdx;

    return (
        <div className={cn('relative transition-transform duration-200 ease-out', className)}>
            {showTopDropLine && (
                <div className="pointer-events-none absolute -top-1.5 inset-x-2 h-1 rounded-full bg-[var(--ds-brand-primary)] shadow-[0_0_8px_rgba(252,175,23,0.75)] z-20 animate-in fade-in duration-150" />
            )}

            <div
                className={cn(
                    'rounded-xl border bg-[var(--ds-surface-card)] overflow-hidden shadow-sm transition-all duration-200 ease-out',
                    isBeingDragged
                        ? 'opacity-45 scale-[0.98] border-dashed border-[var(--ds-brand-primary)] ring-1 ring-[var(--ds-brand-primary)]/40'
                        : 'border-[var(--ds-border-default)]',
                    isPushedDown && 'translate-y-2.5 border-[var(--ds-brand-primary)]/45',
                    isPushedUp && '-translate-y-2.5 border-[var(--ds-brand-primary)]/45'
                )}
                draggable={Boolean(onDragStart)}
                onDragStart={(e) => {
                    if (!onDragStart) return;
                    setListDragState({
                        activeId: itemId,
                        fromIndex: index,
                        overIndex: index,
                        listKey,
                    });
                    onDragStart(e);
                }}
                onDragOver={(e) => {
                    if (!onDrop) return;
                    e.preventDefault();
                    if (
                        listDragState.activeId &&
                        listDragState.listKey === listKey &&
                        listDragState.overIndex !== index
                    ) {
                        setListDragState({ ...listDragState, overIndex: index });
                    }
                }}
                onDrop={(e) => {
                    setListDragState({ activeId: null, fromIndex: -1, overIndex: -1, listKey: null });
                    onDrop && onDrop(e, index, list);
                }}
                onDragEnd={() => {
                    setListDragState({ activeId: null, fromIndex: -1, overIndex: -1, listKey: null });
                }}
            >
                {/* Faixa superior discreta indicando a cor do cabo (mantém o cabeçalho padronizado) */}
                {customColor && (
                    <div className="h-1.5 w-full" style={{ backgroundColor: customColor }} />
                )}

                <div className="flex items-stretch">
                    {onDragStart && (
                        <div
                            className="px-2 flex items-center justify-center cursor-grab active:cursor-grabbing bg-[var(--ds-surface-subtle)] border-r border-[var(--ds-border-default)] text-[var(--ds-text-muted)] hover:text-[var(--ds-text-primary)] transition-colors"
                            onMouseDown={(e) => e.stopPropagation()}
                            title="Arrastar para reordenar"
                        >
                            <GripVertical size={ICON_SIZES.sm} />
                        </div>
                    )}

                    <div
                        className="flex-1 min-w-0 px-3 py-2.5 flex items-start justify-between gap-2 cursor-pointer select-none bg-[var(--ds-surface-subtle)] text-[var(--ds-text-primary)] hover:bg-[var(--ds-surface-subtle-hover)] transition-colors"
                        onClick={() => toggleCollapse(itemId)}
                    >
                        <span className="flex items-start gap-2 text-xs sm:text-sm font-bold min-w-0 flex-1 leading-snug">
                            <span className="mt-0.5 flex items-center gap-1.5 shrink-0">
                                {isCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                                {Icon && <Icon size={14} style={customColor ? { color: customColor } : undefined} />}
                            </span>
                            <span className="min-w-0 break-words whitespace-normal">{title}</span>
                        </span>

                        <div className="flex items-center gap-1 shrink-0 pt-0.5">
                            {extraAction}

                            {auditData && (
                                <AuditInfo
                                    createdBy={auditData.createdBy}
                                    createdAt={auditData.createdAt}
                                    modifiedBy={auditData.modifiedBy}
                                    modifiedAt={auditData.modifiedAt}
                                    mode="popover"
                                />
                            )}

                            {onEdit && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (pendingConn) return;
                                        onEdit();
                                    }}
                                    className={cn(
                                        'p-1.5 rounded-md text-[var(--ds-text-muted)] hover:text-[var(--ds-text-accent)] hover:bg-[var(--ds-surface-card)] transition-colors',
                                        pendingConn && 'opacity-50 cursor-not-allowed'
                                    )}
                                    title="Editar"
                                >
                                    <Edit3 size={12} />
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (pendingConn) return;
                                    onDelete(itemId);
                                }}
                                className={cn(
                                    'p-1.5 rounded-md text-[var(--ds-error-text)] hover:bg-[var(--ds-error-bg)] transition-colors',
                                    pendingConn && 'opacity-50 cursor-not-allowed'
                                )}
                                title="Excluir"
                            >
                                <Trash2 size={12} />
                            </button>
                        </div>
                    </div>
                </div>

                {!isCollapsed && (
                    <div className="bg-[var(--ds-surface-card)] border-t border-[var(--ds-border-default)]">
                        {children}
                    </div>
                )}
            </div>

            {showBottomDropLine && (
                <div className="pointer-events-none absolute -bottom-1.5 inset-x-2 h-1 rounded-full bg-[var(--ds-brand-primary)] shadow-[0_0_8px_rgba(252,175,23,0.75)] z-20 animate-in fade-in duration-150" />
            )}
        </div>
    );
};

// ============================================================================
// LINHA DE PORTA / FIBRA COM POTÊNCIA ÓPTICA, SINAL, DUPLEX E CONEXÃO
// ============================================================================

export const PortRow = ({
    targetItem,
    portIndex,
    basePortIndex,
    side,
    isInput = false,
    overrideLabel = null,
    isPatchPanel = false,
    items,
    connections,
    portLabels,
    signalNames,
    pendingConn,
    portActionsExpanded,
    togglePortActions,
    updatePortLabel,
    handleSignalEdit,
    handleConnect,
    disconnect,
    onTraceRequest,
    onConfirmRequest,
    deleteConnectionDB,
    saveItem,
}) => {
    const indexToUse = basePortIndex !== undefined ? basePortIndex : portIndex;
    const uKey = `${targetItem.id}-${portIndex}-${side}`;
    const conn = findConnection(connections, targetItem.id, portIndex, side);
    const sig = getSignalInfo(items, connections, portLabels, signalNames, targetItem.id, portIndex, side);
    const lit = isFiberLit(sig);
    const power = calculatePower(items, connections, targetItem.id, portIndex, side);

    // Cores técnicas semânticas para potência óptica (dBm)
    const powerColor =
        power === null
            ? 'hidden'
            : power < -25
                ? 'bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30'
                : power < -8
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                    : power < 0
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
                        : 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30';

    let lbl = overrideLabel;
    if (!lbl) {
        if (targetItem.type === 'CABLE') lbl = `Fibra ${portIndex + 1}`;
        else if (targetItem.type === 'SPLITTER') lbl = isInput ? 'IN' : `Out ${portIndex}`;
        else lbl = `Porta ${portIndex + 1}`;
    }
    const disp = portLabels[uKey] || lbl;
    const isPendingOther =
        pendingConn &&
        (pendingConn.id !== targetItem.id || pendingConn.port !== portIndex || pendingConn.side !== side);
    const isPendingSelf =
        pendingConn &&
        pendingConn.id === targetItem.id &&
        pendingConn.port === portIndex &&
        pendingConn.side === side;

    // Cor do círculo da porta / fibra (mantém padrão ABNT para cabos)
    let circleClass =
        'bg-[var(--ds-surface-subtle)] border-[var(--ds-border-input)] text-[var(--ds-text-secondary)]';
    if (targetItem.type === 'CABLE') {
        const cd = ABNT_COLORS[portIndex % 12];
        const isBlackFiber = cd.id === 9; // Preto -> texto branco; demais cores -> texto preto
        circleClass = `${cd.bg} ${isBlackFiber ? 'text-white' : 'text-black'} border-black/15`;
    } else if (isPatchPanel) {
        circleClass =
            'bg-[var(--ds-brand-soft-bg)] text-[var(--ds-text-accent)] border-[var(--ds-brand-soft-border)]';
    } else if (isInput) {
        circleClass = 'bg-emerald-500 text-white border-transparent';
    }

    const getDisplay = () => {
        if (targetItem.type === 'SPLITTER') return isInput ? 'IN' : portIndex;
        if (targetItem.type === 'OLT') {
            if (String(portIndex).startsWith('u-')) return 'U' + (parseInt(String(portIndex).split('-')[1], 10) + 1);
            if (String(portIndex).includes('-p-')) return parseInt(String(portIndex).split('-p-')[1], 10);
        }
        if (targetItem.type === 'DIO' && String(portIndex).includes('-p-')) {
            return parseInt(String(portIndex).split('-p-')[1], 10) + 1;
        }
        if (typeof portIndex === 'number') return portIndex + 1;
        return '•';
    };

    const isExpanded = portActionsExpanded.has(uKey);

    return (
        <div
            className={cn(
                'px-3 py-2.5 flex items-start justify-between gap-2 border-b last:border-b-0 border-[var(--ds-border-subtle)] transition-opacity',
                isPendingOther && 'opacity-50'
            )}
        >
            {/* Esquerda: Círculo + Informações da porta */}
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <div
                    className={cn(
                        'w-6 h-6 mt-0.5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 border',
                        circleClass
                    )}
                >
                    {getDisplay()}
                </div>

                <div className="min-w-0 flex-1">
                    {/* Linha 1: Rótulo + Editar + Potência */}
                    <div className="flex items-center flex-wrap gap-1.5">
                        <span className="text-xs sm:text-sm font-bold text-[var(--ds-text-primary)] truncate">
                            {disp}
                        </span>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (pendingConn) return;
                                updatePortLabel(uKey, disp);
                            }}
                            className={cn(
                                'p-1 rounded text-[var(--ds-text-muted)] hover:text-[var(--ds-text-accent)] hover:bg-[var(--ds-surface-subtle)] transition-colors',
                                pendingConn && 'opacity-50 cursor-not-allowed'
                            )}
                            title="Renomear porta"
                        >
                            <Edit3 size={11} />
                        </button>

                        <span
                            className={cn(
                                'inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0',
                                lit
                                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                    : 'bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)] border-[var(--ds-border-default)]'
                            )}
                            title={lit ? 'Fibra acesa (com luz)' : 'Fibra apagada (sem luz)'}
                        >
                            {lit ? <Lightbulb size={10} /> : <LightbulbOff size={10} />}
                            <span>{lit ? 'Acesa' : 'Apagada'}</span>
                        </span>

                        {power !== null && (
                            <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border', powerColor)}>
                                {power.toFixed(2)} dBm
                            </span>
                        )}
                    </div>

                    {/* Linha 2: Sinal + Toggle Ações */}
                    <div className="flex items-center flex-wrap gap-2 mt-1">
                        <span
                            onClick={(e) => {
                                e.stopPropagation();
                                if (pendingConn) return;
                                handleSignalEdit(targetItem.id, portIndex, side);
                            }}
                            className={cn(
                                'text-xs cursor-pointer transition-colors',
                                sig.length > 0
                                    ? 'font-semibold text-[var(--ds-text-accent)] hover:underline'
                                    : 'text-[var(--ds-text-muted)] hover:text-[var(--ds-text-primary)]',
                                pendingConn && 'opacity-50 cursor-not-allowed'
                            )}
                            title="Clique para editar o sinal"
                        >
                            {sig.length > 0 ? sig.map((s) => s.name).join(' | ') : 'Sem sinal'}
                        </span>

                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                if (pendingConn) return;
                                togglePortActions(uKey);
                            }}
                            className={cn(
                                'text-[11px] font-semibold px-2 py-0.5 rounded-md bg-[var(--ds-surface-subtle)] hover:bg-[var(--ds-surface-subtle-hover)] text-[var(--ds-text-secondary)] flex items-center gap-1 transition-colors',
                                pendingConn && 'opacity-50 cursor-not-allowed'
                            )}
                            title="Mostrar/Ocultar Ações"
                        >
                            {isExpanded ? (
                                <>
                                    Ocultar <ChevronDown size={11} />
                                </>
                            ) : (
                                <>
                                    Ações <ChevronRight size={11} />
                                </>
                            )}
                        </button>
                    </div>

                    {/* Accordion de Ações (Duplex / Rastrear) */}
                    {isExpanded && (
                        <div className="flex flex-wrap items-center gap-2 mt-2 pt-2 border-t border-[var(--ds-border-subtle)]">
                            {['OLT', 'SWITCH', 'ROUTER'].includes(targetItem.type) && (
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        const isDuplex = targetItem.portConfigs?.[indexToUse] === 'duplex';
                                        const connectionsToDelete = connections.filter((c) => {
                                            if (c.fromId !== targetItem.id && c.toId !== targetItem.id) return false;
                                            const portInConn = c.fromId === targetItem.id ? c.fromPort : c.toPort;
                                            return isDuplex
                                                ? portInConn === `${indexToUse}-TX` || portInConn === `${indexToUse}-RX`
                                                : portInConn === indexToUse;
                                        });

                                        const applyConfig = () => {
                                            const newConfigs = { ...(targetItem.portConfigs || {}) };
                                            if (isDuplex) delete newConfigs[indexToUse];
                                            else newConfigs[indexToUse] = 'duplex';
                                            saveItem({ ...targetItem, portConfigs: newConfigs });
                                        };

                                        if (connectionsToDelete.length > 0) {
                                            onConfirmRequest(
                                                'Aviso de Desconexão',
                                                `Esta ação irá desconectar ${connectionsToDelete.length} fibra(s) atrelada(s) a esta porta. Deseja continuar?`,
                                                () => {
                                                    connectionsToDelete.forEach((c) => deleteConnectionDB(c.id));
                                                    applyConfig();
                                                }
                                            );
                                            return;
                                        }
                                        applyConfig();
                                    }}
                                    className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[var(--ds-surface-subtle)] hover:bg-[var(--ds-surface-subtle-hover)] border border-[var(--ds-border-default)] text-[var(--ds-text-primary)] flex items-center gap-1 transition-colors"
                                    title="Alternar entre Simplex (1 fibra) e Duplex (2 fibras)"
                                >
                                    <Layers size={12} />
                                    <span>{targetItem.portConfigs?.[indexToUse] === 'duplex' ? 'Padrão' : 'Duplex'}</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    onTraceRequest(targetItem.id, portIndex, side);
                                }}
                                className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-[var(--ds-brand-soft-bg)] hover:bg-[var(--ds-brand-primary)] hover:text-[var(--ds-brand-on-primary)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] flex items-center gap-1 transition-colors"
                                title="Rastrear Sinal"
                            >
                                <Activity size={12} />
                                <span>Rastrear</span>
                            </button>
                        </div>
                    )}
                </div>
            </div>

            {/* Direita: Conectar / Desconectar */}
            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
                {conn ? (
                    <button
                        type="button"
                        onClick={(e) => {
                            e.stopPropagation();
                            if (pendingConn) return;
                            disconnect(conn.id);
                        }}
                        className={cn(
                            'px-2.5 py-1.5 rounded-lg text-[11px] font-bold border flex items-center gap-1.5 bg-[var(--ds-success-bg)] border-[var(--ds-success-border)] text-[var(--ds-success-text)] hover:bg-[var(--ds-error-bg)] hover:border-[var(--ds-error-border)] hover:text-[var(--ds-error-text)] transition-colors',
                            pendingConn && 'opacity-50 cursor-not-allowed'
                        )}
                        title="Clique para desconectar"
                    >
                        <span>{conn.type === 'PATCH' ? 'Cordão' : 'Fusão'}</span>
                        <X size={12} />
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => handleConnect(targetItem.id, portIndex, side)}
                        className={cn(
                            'px-3 py-1.5 rounded-lg text-[11px] font-extrabold uppercase tracking-wider transition-all active:scale-95',
                            isPendingSelf
                                ? 'bg-[var(--ds-error-solid)] text-white'
                                : 'bg-[var(--ds-brand-primary)] hover:bg-[var(--ds-brand-primary-hover)] text-[var(--ds-brand-on-primary)]'
                        )}
                    >
                        {isPendingSelf ? 'Cancelar' : 'Conectar'}
                    </button>
                )}
            </div>
        </div>
    );
};

// ============================================================================
// SEÇÃO COLAPSÁVEL DE CATEGORIA (ATIVOS, DIO, SPLITTERS, CABOS)
// Inicia sempre recolhida; expande/recolhe ao clicar no cabeçalho da seção
// ============================================================================

export const CollapsibleSection = ({
    sectionKey,
    title,
    count = 0,
    icon: Icon,
    isExpanded = false,
    onToggle,
    children,
}) => {
    if (count === 0) return null;

    return (
        <section className="space-y-2.5">
            <button
                type="button"
                onClick={() => onToggle(sectionKey)}
                aria-expanded={isExpanded}
                className="w-full py-1.5 flex items-center gap-2.5 group select-none text-left"
            >
                <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.18em] text-[var(--ds-text-secondary)] group-hover:text-[var(--ds-text-primary)] transition-colors shrink-0">
                    {isExpanded ? (
                        <ChevronDown size={15} className="text-[var(--ds-text-accent)] shrink-0" />
                    ) : (
                        <ChevronRight size={15} className="text-[var(--ds-text-muted)] group-hover:text-[var(--ds-text-accent)] transition-colors shrink-0" />
                    )}
                    {Icon && <Icon size={13} className="text-[var(--ds-text-accent)] shrink-0" />}
                    <span>{title}</span>
                </span>

                <span className="flex-1 h-px bg-[var(--ds-border-default)] group-hover:bg-[var(--ds-border-hover)] transition-colors" />

                <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] shrink-0">
                    {count}
                </span>
            </button>

            {isExpanded && <div>{children}</div>}
        </section>
    );
};

// ============================================================================
// SEÇÃO COMPARTILHADA DE CABOS CONECTADOS AO NÓ (BOX, POP, TOWER)
// ============================================================================

export const ConnectedCablesSection = ({
    nodeId,
    cables,
    isMaximized = false,
    isExpanded = false,
    onToggle,
    collapsedGroups,
    toggleCollapse,
    pendingConn,
    onDragStart,
    onDrop,
    renameDevice,
    onDelete,
    portRowProps,
}) => {
    if (!cables || cables.length === 0) return null;

    return (
        <CollapsibleSection
            sectionKey="cables"
            title="Cabos"
            count={cables.length}
            icon={Route}
            isExpanded={isExpanded}
            onToggle={onToggle}
        >
            <div className={cn('grid grid-cols-1 gap-3', isMaximized && 'lg:grid-cols-2')}>
                {cables.map((c, index) => (
                    <CollapsibleGroup
                        key={c.id}
                        itemId={c.id}
                        title={`${c.name} (Lado ${c.fromNode === nodeId ? 'A' : 'B'})`}
                        icon={Route}
                        customColor={c.color}
                        collapsedGroups={collapsedGroups}
                        toggleCollapse={toggleCollapse}
                        pendingConn={pendingConn}
                        onDragStart={(e) => onDragStart(e, c)}
                        onDrop={onDrop}
                        index={index}
                        list={cables}
                        onEdit={() => renameDevice(c.id, c.name)}
                        onDelete={onDelete}
                        auditData={{
                            createdBy: c.createdBy,
                            createdAt: c.createdAt,
                            modifiedBy: c.modifiedBy,
                            modifiedAt: c.modifiedAt,
                        }}
                    >
                        <div>
                            {Array.from({ length: c.ports }).map((_, i) => (
                                <PortRow
                                    key={i}
                                    targetItem={c}
                                    portIndex={i}
                                    side={c.fromNode === nodeId ? 'A' : 'B'}
                                    {...portRowProps}
                                />
                            ))}
                        </div>
                    </CollapsibleGroup>
                ))}
            </div>
        </CollapsibleSection>
    );
};

// ============================================================================
// BOTÃO FLUTUANTE DE ADICIONAR (FAB) COM MENU PARA CIMA
// - Quando há apenas 1 opção: clica e aciona diretamente a adição (sem menu)
// - Quando há múltiplas opções: abre menu flutuante para cima com os itens
// ============================================================================

export const FloatingAddMenu = ({ options = [], onSelect, lifted = false }) => {
    const [isOpen, setIsOpen] = useState(false);
    const wrapperRef = useRef(null);

    const isSingleOption = options.length === 1;

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e) => {
            if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (e) => {
            if (hasOpenModals()) return;
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    if (!options || options.length === 0) return null;

    const handleMainClick = () => {
        if (isSingleOption) {
            onSelect(options[0]);
            return;
        }
        setIsOpen((prev) => !prev);
    };

    return (
        <div
            ref={wrapperRef}
            className={cn(
                DS.fabMenu.wrapper,
                'transition-all duration-200',
                lifted && '!bottom-20 sm:!bottom-20'
            )}
        >
            {!isSingleOption && isOpen && (
                <div className={DS.fabMenu.panel} role="menu">
                    {options.map((opt) => {
                        const OptIcon = opt.icon;
                        return (
                            <button
                                key={opt.type}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setIsOpen(false);
                                    onSelect(opt);
                                }}
                                className={DS.fabMenu.item}
                            >
                                {OptIcon && (
                                    <OptIcon
                                        size={ICON_SIZES.sm}
                                        className="text-[var(--ds-text-accent)] shrink-0"
                                    />
                                )}
                                <span>{opt.label || opt.type}</span>
                            </button>
                        );
                    })}
                </div>
            )}

            <button
                type="button"
                onClick={handleMainClick}
                className={DS.fabMenu.button}
                title={
                    isSingleOption
                        ? `Adicionar ${options[0].label || options[0].type}`
                        : isOpen
                            ? 'Fechar opções'
                            : 'Adicionar item'
                }
                aria-label={
                    isSingleOption
                        ? `Adicionar ${options[0].label || options[0].type}`
                        : 'Adicionar item'
                }
                aria-expanded={!isSingleOption ? isOpen : undefined}
                aria-haspopup={!isSingleOption ? 'menu' : undefined}
            >
                {isSingleOption && options[0].icon ? (
                    React.createElement(options[0].icon, { size: 22 })
                ) : (
                    <Plus
                        size={22}
                        strokeWidth={2.75}
                        className={cn(
                            'transition-transform duration-200',
                            !isSingleOption && isOpen && 'rotate-45'
                        )}
                    />
                )}
            </button>
        </div>
    );
};

// ============================================================================
// VIEWPORT DESLIZANTE ENTRE ABAS (LISTA <-> CONEXÕES)
// ============================================================================

export const SlidingTabViewport = ({ viewMode, listContent, connectionsContent }) => {
    const isConnections = viewMode !== 'REPORT';
    const [mountConnections, setMountConnections] = useState(isConnections);

    useEffect(() => {
        if (isConnections) {
            setMountConnections(true);
            return undefined;
        }
        const timer = setTimeout(() => setMountConnections(false), 320);
        return () => clearTimeout(timer);
    }, [isConnections]);

    return (
        <div className="relative flex-1 min-h-0 overflow-hidden">
            <div
                className="flex h-full w-[200%] transition-transform duration-300 ease-out will-change-transform"
                style={{
                    transform: isConnections ? 'translate3d(-50%, 0, 0)' : 'translate3d(0%, 0, 0)',
                }}
            >
                <div className="w-1/2 h-full min-h-0 flex flex-col overflow-hidden">
                    {listContent}
                </div>
                <div className="w-1/2 h-full min-h-0 flex flex-col overflow-hidden">
                    {mountConnections ? connectionsContent : null}
                </div>
            </div>
        </div>
    );
};

// ============================================================================
// RENDERIZADOR DOS MODAIS AUXILIARES (SINAL + RENOMEAÇÃO)
// ============================================================================

export const DetailAuxModals = ({
    signalModalConfig,
    renameModal,
    setRenameModal,
    draftState,
}) => (
    <>
        {signalModalConfig && (
            <ModalPortal isOpen={Boolean(signalModalConfig)} onClose={signalModalConfig.onClose}>
                <SignalModal
                    portKey={signalModalConfig.portKey}
                    initialConfig={signalModalConfig.initialConfig}
                    upstreamSignals={signalModalConfig.upstreamSignals}
                    onSave={signalModalConfig.onSave}
                    onClose={signalModalConfig.onClose}
                />
            </ModalPortal>
        )}
        <RenameModal modal={renameModal} onClose={() => setRenameModal(null)} />
        {draftState && (
            <>
                <UnsavedChangesModal
                    isOpen={draftState.unsavedModalOpen}
                    isSaving={draftState.history.isSaving}
                    onSaveAndExit={draftState.handleSaveAndExit}
                    onDiscardAndExit={draftState.handleDiscardAndExit}
                    onCancel={draftState.handleCancelExit}
                />
                <HistoryLimitModal
                    isOpen={draftState.limitModalOpen}
                    maxHistory={draftState.history.maxHistory}
                    isSaving={draftState.history.isSaving}
                    onSaveNow={draftState.commitDraft}
                    onContinue={() => draftState.setLimitModalOpen(false)}
                />
            </>
        )}
    </>
);

export { DraftActionBar, ComparingOriginalBanner };
