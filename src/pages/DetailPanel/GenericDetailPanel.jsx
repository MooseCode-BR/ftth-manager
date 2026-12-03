/*
 * Painel de Detalhes dedicado a POSTES (POST), OBJETOS (OBJECT) e ÁREAS (AREA).
 * Renderizado no drawer lateral direito (sem alça de maximizar, mesmo padrão do CableDetailPanel),
 * com foco na área de Anotações Técnicas sempre visível e métricas de Perímetro/Área para ÁREAS.
 */

import React, { useState, useEffect } from 'react';
import { Save, Check, Ruler, Maximize2, StickyNote } from 'lucide-react';

import { ITEM_TYPES } from '../../config/constants';
import SpecificationsSection from '../../components/SpecificationsSection';
import { DS, ICON_SIZES, cn } from '../../theme/designSystem';

import {
    useDetailPanelState,
    DetailHeader,
    DetailAuxModals,
} from './shared';

// Distância geodésica em metros (Haversine)
const getDistance = (lat1, lon1, lat2, lon2) => {
    const R = 6371e3;
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const dPhi = ((lat2 - lat1) * Math.PI) / 180;
    const dLambda = ((lon2 - lon1) * Math.PI) / 180;

    const a =
        Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
        Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c;
};

// Área geodésica de polígono em m²
const getGeodesicArea = (coordinates) => {
    let area = 0.0;
    const d2r = Math.PI / 180.0;

    if (coordinates && coordinates.length > 2) {
        for (let i = 0; i < coordinates.length; i++) {
            const p1 = coordinates[i];
            const p2 = coordinates[(i + 1) % coordinates.length];

            const lng1 = (p1.lng ?? p1[1]) * d2r;
            const lat1 = (p1.lat ?? p1[0]) * d2r;
            const lng2 = (p2.lng ?? p2[1]) * d2r;
            const lat2 = (p2.lat ?? p2[0]) * d2r;

            area += (lng2 - lng1) * (2.0 + Math.sin(lat1) + Math.sin(lat2));
        }
        area = (area * 6378137.0 * 6378137.0) / 2.0;
    }
    return Math.abs(area);
};

const GenericDetailPanel = (props) => {
    const {
        item,
        close,
        onEditRequest,
        onOpenNotes,
        onOpenPhotos,
        onDelete,
        saveItem,
        setPendingConn,
    } = props;

    const state = useDetailPanelState(props);

    const [notes, setNotes] = useState(item.notes || '');
    const [savedFeedback, setSavedFeedback] = useState(false);

    useEffect(() => {
        setNotes(item.notes || '');
        setSavedFeedback(false);
    }, [item?.id, item?.notes]);

    const hasUnsavedChanges = notes !== (item.notes || '');

    // Cálculos geométricos para ÁREA
    let perimeter = 0;
    let totalArea = 0;
    if (item.type === 'AREA' && Array.isArray(item.positions) && item.positions.length > 2) {
        for (let i = 0; i < item.positions.length; i++) {
            const p1 = item.positions[i];
            const p2 = item.positions[(i + 1) % item.positions.length];
            const lat1 = p1.lat ?? p1[0];
            const lon1 = p1.lng ?? p1[1];
            const lat2 = p2.lat ?? p2[0];
            const lon2 = p2.lng ?? p2[1];
            perimeter += getDistance(lat1, lon1, lat2, lon2);
        }
        totalArea = getGeodesicArea(item.positions);
    }

    const formattedPerimeter =
        perimeter >= 1000 ? `${(perimeter / 1000).toFixed(2)} km` : `${Math.round(perimeter)} m`;
    const formattedArea =
        totalArea >= 1000000
            ? `${(totalArea / 1000000).toFixed(2)} km²`
            : `${Math.round(totalArea)} m²`;

    const handleSaveNotes = () => {
        saveItem({
            ...item,
            notes,
        });
        setSavedFeedback(true);
        setTimeout(() => setSavedFeedback(false), 1800);
    };

    const typeLabel = ITEM_TYPES[item.type]?.label || 'Item';

    return (
        <div className={cn('flex flex-col h-full w-full', DS.surface.page)}>
            <DetailHeader
                item={item}
                typeBadge={typeLabel}
                showTabs={false}
                showReport={true}
                showNotes={false}
                compactActions={true}
                isGeneratingPdf={state.isGeneratingPdf}
                onEditRequest={onEditRequest}
                onOpenNotes={onOpenNotes}
                onOpenPhotos={onOpenPhotos}
                onDownloadReport={state.handleDownloadReport}
                onDelete={onDelete}
                onClose={() => {
                    close();
                    setPendingConn(null);
                }}
            />

            {/* Área rolável principal: Métricas (para Área) + Anotações Técnicas sempre visíveis */}
            <div className="flex-1 overflow-y-auto px-3.5 py-4 flex flex-col gap-4">
                {item.type === 'AREA' && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] overflow-hidden shadow-sm shrink-0">
                        {item.color && (
                            <div className="h-1.5 w-full" style={{ backgroundColor: item.color }} />
                        )}

                        <div className="p-3.5 grid grid-cols-2 gap-2.5">
                            <div className="p-3 rounded-lg bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)]">
                                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[var(--ds-text-accent)]">
                                    <Ruler size={12} />
                                    <span>Perímetro</span>
                                </span>
                                <p className="text-base font-black text-[var(--ds-text-primary)] mt-1 font-mono">
                                    {formattedPerimeter}
                                </p>
                            </div>

                            <div className="p-3 rounded-lg bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)]">
                                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-[0.16em] text-[var(--ds-text-accent)]">
                                    <Maximize2 size={12} />
                                    <span>Área</span>
                                </span>
                                <p className="text-base font-black text-[var(--ds-text-primary)] mt-1 font-mono">
                                    {formattedArea}
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {/* Especificações Técnicas (Poste e Área; oculto para Objeto) */}
                <SpecificationsSection item={item} />

                {/* Seção principal de Anotações Técnicas */}
                <div className="flex-1 flex flex-col rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] overflow-hidden shadow-sm min-h-[260px]">
                    <div className="px-3.5 py-2.5 bg-[var(--ds-surface-subtle)] border-b border-[var(--ds-border-default)] flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.16em] text-[var(--ds-text-primary)]">
                            <StickyNote size={13} className="text-[var(--ds-text-accent)]" />
                            <span>Anotações</span>
                        </span>
                        {hasUnsavedChanges && (
                            <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ds-text-accent)]">
                                Não salvo
                            </span>
                        )}
                    </div>

                    <div className="flex-1 p-3.5 flex flex-col">
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Escreva observações técnicas sobre este ponto..."
                            className={cn(
                                DS.input.base,
                                'flex-1 min-h-[200px] resize-none leading-relaxed text-sm'
                            )}
                        />
                    </div>
                </div>
            </div>

            {/* Rodapé fixo com ação de salvar anotações */}
            <div className="shrink-0 px-3.5 py-3 bg-[var(--ds-surface-card)] border-t border-[var(--ds-border-default)]">
                <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={!hasUnsavedChanges && !savedFeedback}
                    className={cn(
                        DS.button.primary,
                        'w-full py-3 text-xs'
                    )}
                >
                    {savedFeedback ? (
                        <>
                            <Check size={ICON_SIZES.sm} />
                            <span>Anotações Salvas</span>
                        </>
                    ) : (
                        <>
                            <Save size={ICON_SIZES.sm} />
                            <span>Salvar Anotações</span>
                        </>
                    )}
                </button>
            </div>

            <DetailAuxModals
                signalModalConfig={state.signalModalConfig}
                renameModal={state.renameModal}
                setRenameModal={state.setRenameModal}
            />
        </div>
    );
};

export default GenericDetailPanel;
