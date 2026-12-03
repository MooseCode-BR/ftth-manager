/*
 * Painel de Detalhes dedicado a CAIXAS ÓPTICAS (CEO, CTO, etc.).
 * Focado em Splitters, Cabos conectados e Fusões (aba Equipamentos + aba Conexões).
 */

import React from 'react';
import { ITEM_TYPES } from '../../config/constants';
import { SplitterIcon } from '../../components/icons';
import SpecificationsSection from '../../components/SpecificationsSection';
import { DS, cn } from '../../theme/designSystem';

import ConnectionWorkbench from './ConnectionWorkbench';
import {
    useDetailPanelState,
    DetailHeader,
    CollapsibleGroup,
    CollapsibleSection,
    PortRow,
    ConnectedCablesSection,
    FloatingAddMenu,
    DetailAuxModals,
    SlidingTabViewport,
    DraftActionBar,
    ComparingOriginalBanner,
} from './shared';

const BOX_DEVICE_OPTIONS = [
    { type: 'SPLITTER', label: 'Splitter', icon: SplitterIcon, ports: 8 },
];

const BoxDetailPanel = (props) => {
    const {
        item,
        items,
        connections,
        portLabels,
        signalNames,
        close,
        onOpenNotes,
        openAddModal,
        onEditRequest,
        onConfirmRequest,
        onAlertRequest,
        saveConnection,
        deleteConnectionDB,
        saveItem,
        pendingConn,
        setPendingConn,
        onDelete,
        onOpenPhotos,
        onTraceRequest,
    } = props;

    const state = useDetailPanelState(props);
    const effItems = state.effectiveItems;
    const effConnections = state.effectiveConnections;
    const effPortLabels = state.effectivePortLabels;
    const effSignalNames = state.effectiveSignalNames;
    const hasDraftBar = state.history.hasHistory || state.history.isComparing;

    const splitters = effItems
        .filter((i) => i.parentId === item.id)
        .sort((a, b) => (a.order || 0) - (b.order || 0));

    const cables = effItems
        .filter((i) => (i.fromNode === item.id || i.toNode === item.id) && i.type === 'CABLE')
        .sort((a, b) => (a.order || 0) - (b.order || 0));

    const portRowProps = {
        items: effItems,
        connections: effConnections,
        portLabels: effPortLabels,
        signalNames: effSignalNames,
        pendingConn,
        portActionsExpanded: state.portActionsExpanded,
        togglePortActions: state.togglePortActions,
        updatePortLabel: state.updatePortLabel,
        handleSignalEdit: state.handleSignalEdit,
        handleConnect: state.handleConnect,
        disconnect: state.disconnect,
        onTraceRequest,
        onConfirmRequest,
        deleteConnectionDB: state.draftDeleteConnection,
        saveItem: state.draftSaveItem,
    };

    return (
        <div
            className={cn('relative flex flex-col h-full w-full', DS.surface.page)}
            onClick={() => {
                if (pendingConn) setPendingConn(null);
            }}
        >
            <DetailHeader
                item={item}
                typeBadge={ITEM_TYPES[item.type]?.label || 'Caixa Óptica'}
                isFullscreen={state.isFullscreen}
                viewMode={state.viewMode}
                setViewMode={state.setViewMode}
                showTabs={true}
                showReport={true}
                isGeneratingPdf={state.isGeneratingPdf}
                onEditRequest={onEditRequest}
                onOpenNotes={onOpenNotes}
                onOpenPhotos={onOpenPhotos}
                onDownloadReport={state.handleDownloadReport}
                onDelete={onDelete}
                onClose={() =>
                    state.requestClose(() => {
                        close();
                        setPendingConn(null);
                    })
                }
            />

            <SlidingTabViewport
                viewMode={state.viewMode}
                listContent={
                    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
                    {/* Área rolável de Splitters e Cabos */}
                    <div className="flex-1 overflow-y-auto px-4 sm:px-6 pt-4 pb-24">
                        <SpecificationsSection item={item} className="mb-3" />
                        {splitters.length === 0 && cables.length === 0 ? (
                            <div className="py-12 text-center rounded-xl border border-dashed border-[var(--ds-border-default)] bg-[var(--ds-surface-card)]">
                                <p className={DS.text.secondary}>
                                    Nenhum splitter ou cabo conectado nesta caixa ainda.
                                </p>
                                <p className={cn(DS.text.muted, 'mt-1')}>
                                    Toque no botão + no canto inferior direito para adicionar um splitter.
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                <CollapsibleSection
                                    sectionKey="splitters"
                                    title="Splitters"
                                    count={splitters.length}
                                    icon={SplitterIcon}
                                    isExpanded={state.expandedSections.has('splitters')}
                                    onToggle={state.toggleSection}
                                >
                                    <div className={cn('grid grid-cols-1 gap-3', props.isMaximized && 'lg:grid-cols-2')}>
                                        {splitters.map((d, index) => (
                                            <CollapsibleGroup
                                                key={d.id}
                                                itemId={d.id}
                                                title={d.name}
                                                icon={ITEM_TYPES[d.type]?.icon}
                                                collapsedGroups={state.collapsedGroups}
                                                toggleCollapse={state.toggleCollapse}
                                                pendingConn={pendingConn}
                                                onDragStart={(e) => state.onDragStart(e, d)}
                                                onDrop={state.onDrop}
                                                index={index}
                                                list={splitters}
                                                onEdit={() => state.renameDevice(d.id, d.name)}
                                                onDelete={state.draftDeleteInternalItem}
                                                auditData={{
                                                    createdBy: d.createdBy,
                                                    createdAt: d.createdAt,
                                                    modifiedBy: d.modifiedBy,
                                                    modifiedAt: d.modifiedAt,
                                                }}
                                            >
                                                <div>
                                                    <SpecificationsSection item={d} compact={true} className="px-2.5 pt-2 pb-1" />
                                                    {d.type === 'SPLITTER' && (
                                                        <PortRow
                                                            targetItem={d}
                                                            portIndex={0}
                                                            side="A"
                                                            isInput={true}
                                                            overrideLabel="ENTRADA"
                                                            {...portRowProps}
                                                        />
                                                    )}
                                                    {Array.from({
                                                        length: d.type === 'SPLITTER' ? d.ports - 1 : d.ports,
                                                    }).map((_, i) => {
                                                        const pIndex = d.type === 'SPLITTER' ? i + 1 : i;
                                                        return (
                                                            <PortRow
                                                                key={i}
                                                                targetItem={d}
                                                                basePortIndex={pIndex}
                                                                portIndex={pIndex}
                                                                side="A"
                                                                isInput={false}
                                                                overrideLabel={
                                                                    d.type === 'SPLITTER' ? `Saída ${pIndex}` : null
                                                                }
                                                                {...portRowProps}
                                                            />
                                                        );
                                                    })}
                                                </div>
                                            </CollapsibleGroup>
                                        ))}
                                    </div>
                                </CollapsibleSection>

                                <ConnectedCablesSection
                                    nodeId={item.id}
                                    cables={cables}
                                    isMaximized={props.isMaximized}
                                    isExpanded={state.expandedSections.has('cables')}
                                    onToggle={state.toggleSection}
                                    collapsedGroups={state.collapsedGroups}
                                    toggleCollapse={state.toggleCollapse}
                                    pendingConn={pendingConn}
                                    onDragStart={state.onDragStart}
                                    onDrop={state.onDrop}
                                    renameDevice={state.renameDevice}
                                    onDelete={onDelete}
                                    portRowProps={portRowProps}
                                />
                            </div>
                        )}
                    </div>

                    {/* Botão flutuante direto (opção única: Splitter) */}
                    <FloatingAddMenu
                        options={BOX_DEVICE_OPTIONS}
                        lifted={hasDraftBar}
                        onSelect={(opt) =>
                            openAddModal({
                                mode: 'SPLITTER',
                                itemType: opt.type,
                                parentId: item.id,
                                defaultName: `${opt.type} ${splitters.length + 1}`,
                                defaultPorts: opt.ports,
                                onCustomSave: state.draftAddItem,
                            })
                        }
                    />
                </div>
                }
                connectionsContent={
                    <ConnectionWorkbench
                        item={item}
                        items={effItems}
                        connections={effConnections}
                        portLabels={effPortLabels}
                        signalNames={effSignalNames}
                        saveConnection={state.draftSaveConnection}
                        deleteConnectionDB={state.draftDeleteConnection}
                        onAlertRequest={onAlertRequest}
                        pendingConn={pendingConn}
                        setPendingConn={setPendingConn}
                        saveItem={state.draftSaveItem}
                        saveItemSilent={saveItem}
                        onFullscreenChange={state.handleFullscreenChange}
                        onConfirmRequest={onConfirmRequest}
                        hasBottomDraftBar={hasDraftBar}
                        isReadOnly={state.history.isComparing}
                    />
                }
            />

            <ComparingOriginalBanner
                visible={state.history.isComparing}
                onExitCompare={() => state.history.setIsComparing(false)}
            />

            <DraftActionBar
                visible={hasDraftBar}
                canUndo={state.history.canUndo}
                canRedo={state.history.canRedo}
                isComparing={state.history.isComparing}
                isSaving={state.history.isSaving}
                pastCount={state.history.pastCount}
                onUndo={state.history.undo}
                onRedo={state.history.redo}
                onToggleCompare={state.history.toggleCompare}
                onRequestReset={state.requestReset}
                onSave={state.commitDraft}
            />

            <DetailAuxModals
                signalModalConfig={state.signalModalConfig}
                renameModal={state.renameModal}
                setRenameModal={state.setRenameModal}
                draftState={state}
            />
        </div>
    );
};

export default BoxDetailPanel;
