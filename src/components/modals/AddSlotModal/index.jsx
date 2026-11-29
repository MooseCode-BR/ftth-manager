/*
 * Modal para adicionar um novo Slot na OLT ou Card no DIO.
 * Estilizado com o Design System centralizado usando RightSubDrawer
 * com animação suave de entrada e saída pela direita.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Layers, Plus, X } from 'lucide-react';
import { RightSubDrawer } from '../../ModalPortal';
import { DS, ICON_SIZES, cn } from '../../../theme/designSystem';

const AddSlotModal = ({ isOpen = true, config, onConfirm, onCancel }) => {
    const snapshotRef = useRef(config || { type: 'OLT', nextIndex: 0 });
    if (isOpen && config) {
        snapshotRef.current = config;
    }

    const activeConfig = snapshotRef.current || { type: 'OLT', nextIndex: 0 };
    const isOLT = activeConfig.type === 'OLT';

    const [name, setName] = useState(
        isOLT
            ? `Slot ${activeConfig.nextIndex ?? 0}`
            : `Card ${(activeConfig.nextIndex ?? 0) + 1}`
    );
    const [portCount, setPortCount] = useState(isOLT ? 16 : 12);

    useEffect(() => {
        if (!isOpen || !config) return;
        const olt = config.type === 'OLT';
        setName(olt ? `Slot ${config.nextIndex ?? 0}` : `Card ${(config.nextIndex ?? 0) + 1}`);
        setPortCount(olt ? 16 : 12);
    }, [isOpen, config]);

    const handleSubmit = () => {
        if (name && name.trim() && onConfirm) {
            onConfirm(name.trim(), portCount);
        }
    };

    return (
        <RightSubDrawer isOpen={isOpen} onClose={onCancel}>
            {/* Cabeçalho padronizado */}
            <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                <div className={DS.card.accentBar} />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                            <Layers size={ICON_SIZES.md} />
                        </div>
                        <div className="min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                {isOLT ? 'Interface OLT' : 'Bandeja DIO'}
                            </span>
                            <h3 className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate">
                                {isOLT ? 'Nova Placa PON' : 'Novo Card DIO'}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onCancel}
                        className={DS.button.iconSurface}
                        title="Fechar"
                        aria-label="Fechar"
                    >
                        <X size={ICON_SIZES.lg} />
                    </button>
                </div>
            </div>

            {/* Corpo rolável */}
            <div className="flex-1 overflow-y-auto px-4 py-4">
                <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-4 shadow-sm">
                    <div>
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Nome / Identificação</label>
                        <input
                            autoFocus
                            className={DS.input.base}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSubmit();
                                }
                            }}
                            required
                        />
                    </div>

                    <div>
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Quantidade de Portas</label>
                        <input
                            type="number"
                            className={DS.input.base}
                            value={portCount}
                            onChange={(e) => setPortCount(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleSubmit();
                                }
                            }}
                            required
                        />
                    </div>
                </div>
            </div>

            {/* Rodapé fixo */}
            <div className="shrink-0 px-4 py-3 bg-[var(--ds-surface-card)] border-t border-[var(--ds-border-default)] flex items-center gap-2.5">
                <button
                    type="button"
                    onClick={onCancel}
                    className={cn(DS.button.neutral, 'flex-1 py-2.5 text-xs')}
                >
                    Cancelar
                </button>
                <button
                    type="button"
                    onClick={handleSubmit}
                    className={cn(DS.button.primary, 'flex-1 py-2.5 text-xs')}
                >
                    <Plus size={ICON_SIZES.sm} />
                    <span>Adicionar</span>
                </button>
            </div>
        </RightSubDrawer>
    );
};

export default AddSlotModal;
