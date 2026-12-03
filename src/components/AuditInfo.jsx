import React, { useState, useRef, useEffect } from 'react';
import ReactDOM from 'react-dom';
import { Info, X, User, Clock, Edit3 } from 'lucide-react';
import useUserInfo from '../hooks/useUserInfo';
import usePopover from '../hooks/usePopover';
import { DS, ICON_SIZES, cn } from '../theme/designSystem';

// --- Sub-componente: UserBadge ---
const UserBadge = ({ userRef }) => {
    const { userInfo, loading } = useUserInfo(userRef);
    const [showTooltip, setShowTooltip] = useState(false);
    const badgeRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (badgeRef.current && !badgeRef.current.contains(e.target)) {
                setShowTooltip(false);
            }
        };
        if (showTooltip) document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [showTooltip]);

    if (loading) {
        return (
            <span className="text-[11px] italic text-[var(--ds-text-subtle)]" aria-busy="true">
                Carregando...
            </span>
        );
    }
    if (!userInfo) {
        return <span className="text-[11px] italic text-[var(--ds-text-subtle)]">—</span>;
    }

    const { displayName, email, photoURL } = userInfo;

    const avatar = (photoURL && photoURL.trim()) ? (
        <img
            src={photoURL}
            alt={`Avatar de ${displayName || email}`}
            className="w-5 h-5 rounded-full object-cover shrink-0 border border-[var(--ds-border-default)]"
            referrerPolicy="no-referrer"
        />
    ) : (
        <div
            className="w-5 h-5 rounded-full shrink-0 border border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)] flex items-center justify-center"
            aria-hidden="true"
        >
            <User size={11} />
        </div>
    );

    if (!displayName) {
        return (
            <span className="relative inline-flex items-center gap-1.5" ref={badgeRef}>
                {avatar}
                <span className="text-xs font-medium text-[var(--ds-text-secondary)] break-all" title={email}>
                    {email}
                </span>
            </span>
        );
    }

    return (
        <span className="relative inline-flex items-center gap-1.5" ref={badgeRef}>
            {avatar}
            <button
                type="button"
                className="p-0 bg-transparent border-0 border-b border-dotted border-[var(--ds-border-hover)] hover:border-[var(--ds-brand-primary)] text-xs font-bold text-[var(--ds-text-primary)] hover:text-[var(--ds-text-accent)] transition-colors text-left cursor-pointer"
                onClick={() => setShowTooltip((prev) => !prev)}
                onMouseEnter={() => setShowTooltip(true)}
                onMouseLeave={() => setShowTooltip(false)}
                aria-expanded={showTooltip}
                title={email}
            >
                {displayName}
            </button>
            {showTooltip && (
                <span
                    className="absolute bottom-[calc(100%+6px)] left-1/2 -translate-x-1/2 whitespace-nowrap text-[11px] font-semibold px-2.5 py-1 rounded-lg z-[100000] bg-[var(--ds-surface-card)] text-[var(--ds-text-primary)] border border-[var(--ds-border-default)] shadow-xl pointer-events-none animate-in fade-in duration-150"
                    role="tooltip"
                >
                    {email}
                </span>
            )}
        </span>
    );
};

// --- Formatar data ---
const formatDate = (dateStr) => {
    if (!dateStr) return null;
    try {
        const d = new Date(dateStr);
        if (isNaN(d.getTime())) throw new Error('Data inválida');
        return d.toLocaleDateString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
        });
    } catch {
        return dateStr;
    }
};

// --- Sub-componente: AuditContent ---
const AuditContent = ({ createdBy, createdAt, modifiedBy, modifiedAt }) => {
    const hasData = createdBy || createdAt || modifiedBy || modifiedAt;

    return (
        <div className="p-3 flex flex-col gap-2.5">
            <div className="flex items-start gap-2.5">
                <div
                    className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] text-[var(--ds-text-accent)] mt-0.5"
                    aria-hidden="true"
                >
                    <User size={ICON_SIZES.xs} />
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ds-text-muted)]">
                        Criado por
                    </span>
                    {hasData ? (
                        <div className="flex flex-col gap-0.5">
                            <UserBadge userRef={createdBy} />
                            {createdAt && (
                                <span className="text-[11px] font-mono text-[var(--ds-text-muted)]">
                                    {formatDate(createdAt)}
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="text-[11px] italic text-[var(--ds-text-subtle)]">
                            Informação não disponível
                        </span>
                    )}
                </div>
            </div>

            {(modifiedBy || modifiedAt) && (
                <div className="flex items-start gap-2.5 pt-2.5 border-t border-[var(--ds-border-subtle)]">
                    <div
                        className="w-7 h-7 rounded-lg shrink-0 flex items-center justify-center bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] text-[var(--ds-text-secondary)] mt-0.5"
                        aria-hidden="true"
                    >
                        <Edit3 size={ICON_SIZES.xs} />
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--ds-text-muted)]">
                            Última modificação
                        </span>
                        <div className="flex flex-col gap-0.5">
                            <UserBadge userRef={modifiedBy} />
                            {modifiedAt && (
                                <span className="text-[11px] font-mono text-[var(--ds-text-muted)]">
                                    {formatDate(modifiedAt)}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

// --- Componente Principal: AuditInfo ---
const AuditInfo = ({ createdBy, createdAt, modifiedBy, modifiedAt, mode = 'popover' }) => {
    const { isOpen, toggle, close, portalPos, btnRef, portalRef } = usePopover();

    if (mode === 'inline') {
        return (
            <div className={cn(DS.card.base, 'overflow-hidden')}>
                <AuditContent
                    createdBy={createdBy}
                    createdAt={createdAt}
                    modifiedBy={modifiedBy}
                    modifiedAt={modifiedAt}
                />
            </div>
        );
    }

    return (
        <div className="relative inline-flex items-center">
            <button
                type="button"
                ref={btnRef}
                className={cn(
                    'w-7 h-7 rounded-lg inline-flex items-center justify-center transition-colors active:scale-95',
                    isOpen
                        ? 'bg-[var(--ds-brand-soft-bg)] text-[var(--ds-text-accent)]'
                        : 'bg-transparent text-[var(--ds-text-muted)] hover:bg-[var(--ds-brand-soft-bg)] hover:text-[var(--ds-text-accent)]'
                )}
                onClick={toggle}
                title="Informações de auditoria"
                aria-expanded={isOpen}
                aria-haspopup="dialog"
            >
                <Info size={ICON_SIZES.xs} />
            </button>

            {isOpen && ReactDOM.createPortal(
                <div
                    ref={portalRef}
                    className="absolute z-[99999] min-w-[260px] max-w-[320px] pointer-events-auto"
                    style={{ top: portalPos.top, left: portalPos.left, transform: 'translateX(-50%)' }}
                    onClick={(e) => e.stopPropagation()}
                    role="dialog"
                    aria-label="Detalhes do Histórico"
                >
                    <div className="rounded-xl bg-[var(--ds-surface-card)] border border-[var(--ds-border-default)] shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
                        <div className={DS.card.accentBar} />
                        <div className="px-3 py-2 border-b border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/60 flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-[0.16em] text-[var(--ds-text-secondary)]">
                                <Clock size={13} className="text-[var(--ds-text-accent)] shrink-0" aria-hidden="true" />
                                <span>Histórico</span>
                            </span>
                            <button
                                type="button"
                                className="w-7 h-7 rounded-lg bg-[var(--ds-surface-subtle)] hover:bg-[var(--ds-surface-subtle-hover)] text-[var(--ds-text-muted)] hover:text-[var(--ds-text-primary)] active:scale-95 flex items-center justify-center transition-colors"
                                onClick={close}
                                aria-label="Fechar popover"
                            >
                                <X size={ICON_SIZES.xs} />
                            </button>
                        </div>
                        <AuditContent
                            createdBy={createdBy}
                            createdAt={createdAt}
                            modifiedBy={modifiedBy}
                            modifiedAt={modifiedAt}
                        />
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export { UserBadge, formatDate };
export default AuditInfo;
