/*
 * Modal de Diálogo de Alerta padronizado pelo Design System centralizado (Light & Dark).
 * Suporta fechamento por clique fora (com proteção contra ghost-click mobile), botão X, ESC e Enter.
 */

import React, { useEffect, useRef } from 'react';
import { Bell, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import { DS, ICON_SIZES, cn } from '../../theme/designSystem';

const resolveAlertTone = (title = '') => {
    const t = String(title).toLowerCase();
    if (t.includes('sucesso') || t.includes('concluíd') || t.includes('concluid')) {
        return {
            Icon: CheckCircle2,
            boxClass: 'bg-[var(--ds-success-bg)] border-[var(--ds-success-border)] text-[var(--ds-success-text)]',
        };
    }
    if (t.includes('erro') || t.includes('falha') || t.includes('bloquead')) {
        return {
            Icon: AlertTriangle,
            boxClass: 'bg-[var(--ds-error-bg)] border-[var(--ds-error-border)] text-[var(--ds-error-text)]',
        };
    }
    if (t.includes('atenção') || t.includes('atencao') || t.includes('aviso')) {
        return {
            Icon: AlertTriangle,
            boxClass: 'bg-[var(--ds-warning-bg)] border-[var(--ds-warning-border)] text-[var(--ds-warning-text)]',
        };
    }
    return {
        Icon: Bell,
        boxClass: 'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)]',
    };
};

const AlertModal = ({ title, message, onClose }) => {
    const overlayRef = useRef(null);
    const mountTime = useRef(Date.now());

    useEffect(() => {
        overlayRef.current?.focus();
    }, []);

    const handleKeyDown = (e) => {
        if (e.key === 'Escape' || e.key === 'Enter') {
            e.stopPropagation();
            onClose?.();
        }
    };

    const handleOverlayClick = (e) => {
        if (e.target !== e.currentTarget) return;
        // Evita que o "ghost click" do TouchStart feche o modal instantaneamente
        if (Date.now() - mountTime.current < 250) return;
        onClose?.();
    };

    const { Icon, boxClass } = resolveAlertTone(title);

    return (
        <div
            className={DS.modal.overlay}
            onClick={handleOverlayClick}
            onKeyDown={handleKeyDown}
            tabIndex={-1}
            ref={overlayRef}
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="ds-alert-modal-title"
        >
            <div
                className={cn(DS.modal.container, 'max-w-sm animate-in zoom-in-95 duration-150')}
                onClick={(e) => e.stopPropagation()}
            >
                <div className={DS.card.accentBar} />

                {/* Cabeçalho */}
                <div className="px-5 pt-4 pb-3 flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={cn('w-10 h-10 rounded-xl border flex items-center justify-center shrink-0', boxClass)}>
                            <Icon size={ICON_SIZES.lg} />
                        </div>
                        <h3
                            id="ds-alert-modal-title"
                            className="text-base font-extrabold text-[var(--ds-text-primary)] leading-snug break-words"
                        >
                            {title || 'Aviso'}
                        </h3>
                    </div>

                    <button
                        type="button"
                        onClick={onClose}
                        className={cn(DS.button.iconSurface, 'w-8 h-8 shrink-0')}
                        title="Fechar"
                        aria-label="Fechar alerta"
                    >
                        <X size={ICON_SIZES.sm} />
                    </button>
                </div>

                {/* Corpo da mensagem (suporta texto simples ou JSX) */}
                <div className={cn('px-5 pb-5', DS.text.body)}>
                    {message}
                </div>

                {/* Rodapé */}
                <div className="px-5 py-3.5 border-t border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/50 flex justify-end">
                    <button
                        type="button"
                        onClick={onClose}
                        className={cn(DS.button.primary, 'py-2.5 px-6 text-xs min-w-[96px]')}
                    >
                        OK
                    </button>
                </div>
            </div>
        </div>
    );
};

export default AlertModal;