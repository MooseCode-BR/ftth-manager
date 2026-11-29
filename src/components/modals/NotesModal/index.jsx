/*
 * Modal de Anotações / Notas estilizado com o Design System centralizado.
 * Abre como sub-drawer lateral direito (de cima a baixo) com animação suave
 * de entrada (direita -> esquerda) e saída (esquerda -> direita).
 */

import React, { useState, useEffect } from 'react';
import { FileText, Save, X } from 'lucide-react';
import { RightSubDrawer } from '../../ModalPortal';
import { DS, ICON_SIZES, cn } from '../../../theme/designSystem';

const NotesModal = ({ isOpen = true, title = 'Notas', initialNotes = '', onSave, onClose }) => {
    const [text, setText] = useState(initialNotes || '');

    useEffect(() => {
        if (isOpen) {
            setText(initialNotes || '');
        }
    }, [isOpen, initialNotes]);

    const cleanTitle = (title || 'Notas').replace(/^Nota:\s*/i, '');

    return (
        <RightSubDrawer isOpen={isOpen} onClose={onClose}>
            {/* Cabeçalho padronizado */}
            <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                <div className={DS.card.accentBar} />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                            <FileText size={ICON_SIZES.md} />
                        </div>
                        <div className="min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                Anotações
                            </span>
                            <h3 className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate" title={cleanTitle}>
                                {cleanTitle}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className={DS.button.iconSurface}
                        title="Fechar"
                        aria-label="Fechar anotações"
                    >
                        <X size={ICON_SIZES.lg} />
                    </button>
                </div>
            </div>

            {/* Corpo (Textarea ocupando toda a altura disponível) */}
            <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col">
                <div className="flex-1 flex flex-col rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] overflow-hidden shadow-sm">
                    <div className="px-3.5 py-2.5 bg-[var(--ds-surface-subtle)] border-b border-[var(--ds-border-default)]">
                        <span className={DS.text.label}>Observações / Detalhes</span>
                    </div>
                    <div className="flex-1 p-3.5 flex flex-col">
                        <textarea
                            autoFocus
                            className={cn(
                                DS.input.base,
                                'flex-1 min-h-[240px] resize-none leading-relaxed text-sm'
                            )}
                            placeholder="Digite informações técnicas, referências de endereço ou observações gerais sobre este item..."
                            value={text}
                            onChange={(e) => setText(e.target.value)}
                        />
                    </div>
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
                    onClick={() => onSave && onSave(text)}
                    className={cn(DS.button.primary, 'flex-1 py-2.5 text-xs')}
                >
                    <Save size={ICON_SIZES.sm} />
                    <span>Salvar Nota</span>
                </button>
            </div>
        </RightSubDrawer>
    );
};

export default NotesModal;
