/*
 * Modal de gerenciamento e segmentação de sinais ópticos.
 * Estilizado com o Design System centralizado (Light & Dark).
 * Permite definir se a fibra está ACESA (com luz) ou APAGADA (reserva/sem luz)
 * exclusivamente no ponto onde o sinal local é criado/adicionado.
 */

import React, { useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import {
    Plus,
    Trash2,
    Tag,
    CheckSquare,
    Square,
    Lightbulb,
    LightbulbOff,
    X,
    Save,
} from 'lucide-react';
import { DS, ICON_SIZES, cn } from '../../../theme/designSystem';

const SignalModal = ({ portKey, initialConfig, upstreamSignals = [], onSave, onClose }) => {
    const initialLocal = Array.isArray(initialConfig)
        ? initialConfig
        : initialConfig?.local ||
          (typeof initialConfig === 'string' ? [{ id: uuidv4(), name: initialConfig }] : []);

    const [localSignals, setLocalSignals] = useState(initialLocal);
    const [allowedIds, setAllowedIds] = useState(
        initialConfig?.allowed || upstreamSignals.map((s) => s.id)
    );
    const [newSignalName, setNewSignalName] = useState('');
    // Estado de iluminação da fibra neste ponto de origem (padrão: true ao criar sinal novo, ou valor salvo)
    const [isLit, setIsLit] = useState(
        initialConfig && typeof initialConfig === 'object' && typeof initialConfig.isLit === 'boolean'
            ? initialConfig.isLit
            : initialLocal.length > 0
                ? false
                : true
    );

    const hasLocalSignals = localSignals.length > 0 || newSignalName.trim().length > 0;

    const addLocalSignal = () => {
        if (newSignalName.trim()) {
            setLocalSignals([...localSignals, { id: uuidv4(), name: newSignalName.trim() }]);
            setNewSignalName('');
        }
    };

    const removeLocalSignal = (id) => {
        setLocalSignals(localSignals.filter((s) => s.id !== id));
    };

    const toggleAllowed = (id) => {
        const newSet = new Set(allowedIds);
        if (newSet.has(id)) newSet.delete(id);
        else newSet.add(id);
        setAllowedIds(Array.from(newSet));
    };

    const handleSave = () => {
        const cleanedLocal = localSignals
            .map((s) => ({ ...s, name: (s.name || '').trim() }))
            .filter((s) => s.name.length > 0);

        if (newSignalName.trim()) {
            cleanedLocal.push({ id: uuidv4(), name: newSignalName.trim() });
        }

        onSave({
            local: cleanedLocal,
            allowed: allowedIds.length === upstreamSignals.length ? null : allowedIds,
            isLit: cleanedLocal.length > 0 ? Boolean(isLit) : false,
        });
        onClose();
    };

    return (
        <div
            className="fixed inset-0 bg-[var(--ds-surface-overlay)] flex items-center justify-center p-4 animate-in fade-in duration-150"
            onClick={(e) => {
                if (e.target === e.currentTarget) onClose && onClose();
            }}
        >
            <div className={cn(DS.modal.container, 'max-w-md flex flex-col max-h-[85vh]')}>
                <div className={DS.card.accentBar} />

                {/* Cabeçalho */}
                <div className="px-5 py-3.5 border-b border-[var(--ds-border-default)] flex items-center justify-between gap-3 shrink-0">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                            <Tag size={ICON_SIZES.md} />
                        </div>
                        <div className="min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.2em] text-[var(--ds-text-accent)] leading-none mb-0.5">
                                Segmentação Óptica
                            </span>
                            <h3 className="text-base font-black text-[var(--ds-text-primary)] truncate">
                                Gerenciar Sinais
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
                        <X size={ICON_SIZES.md} />
                    </button>
                </div>

                {/* Corpo rolável */}
                <div className="flex-1 overflow-y-auto p-5 space-y-4">
                    {/* Seção Upstream (Entrada) */}
                    {upstreamSignals.length > 0 && (
                        <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/60 p-3.5 space-y-2.5">
                            <h4 className={DS.text.label}>Sinais de Entrada (Upstream)</h4>
                            <div className="space-y-1.5">
                                {upstreamSignals.map((sig) => {
                                    const checked = allowedIds.includes(sig.id);
                                    return (
                                        <button
                                            key={sig.id}
                                            type="button"
                                            onClick={() => toggleAllowed(sig.id)}
                                            className="w-full px-2.5 py-2 rounded-lg bg-[var(--ds-surface-card)] border border-[var(--ds-border-default)] hover:border-[var(--ds-border-hover)] flex items-center justify-between gap-2 text-left transition-colors"
                                        >
                                            <span className="flex items-center gap-2 min-w-0">
                                                {checked ? (
                                                    <CheckSquare size={16} className="text-[var(--ds-text-accent)] shrink-0" />
                                                ) : (
                                                    <Square size={16} className="text-[var(--ds-text-muted)] shrink-0" />
                                                )}
                                                <span className="text-xs font-bold text-[var(--ds-text-primary)] truncate">
                                                    {sig.name}
                                                </span>
                                            </span>
                                            <span
                                                className={cn(
                                                    'inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold border shrink-0',
                                                    sig.isLit
                                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30'
                                                        : 'bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)] border-[var(--ds-border-default)]'
                                                )}
                                            >
                                                {sig.isLit ? <Lightbulb size={10} /> : <LightbulbOff size={10} />}
                                                <span>{sig.isLit ? 'Acesa' : 'Apagada'}</span>
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="text-[11px] text-[var(--ds-text-muted)]">
                                Selecione quais sinais continuam propagando por esta porta.
                            </p>
                        </div>
                    )}

                    {/* Seção Local (Sinais adicionados nesta fibra/porta) */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)]/60 p-3.5 space-y-3">
                        <h4 className={DS.text.label}>Sinais Adicionados (Origem Local)</h4>

                        {localSignals.length > 0 && (
                            <div className="space-y-2">
                                {localSignals.map((sig, i) => (
                                    <div key={sig.id} className="flex items-center gap-2">
                                        <input
                                            className={cn(DS.input.base, 'flex-1 py-2 text-xs')}
                                            value={sig.name}
                                            onChange={(e) => {
                                                const newSigs = [...localSignals];
                                                newSigs[i] = { ...newSigs[i], name: e.target.value };
                                                setLocalSignals(newSigs);
                                            }}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => removeLocalSignal(sig.id)}
                                            className="w-9 h-9 rounded-lg border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] text-[var(--ds-error-text)] hover:bg-[var(--ds-error-bg)] hover:border-[var(--ds-error-border)] flex items-center justify-center shrink-0 transition-colors"
                                            title="Remover sinal"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Input Novo Sinal */}
                        <div className="flex items-center gap-2">
                            <input
                                className={cn(DS.input.base, 'flex-1 py-2 text-xs')}
                                placeholder="Nome do novo sinal..."
                                value={newSignalName}
                                onChange={(e) => setNewSignalName(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        addLocalSignal();
                                    }
                                }}
                            />
                            <button
                                type="button"
                                onClick={addLocalSignal}
                                className={cn(DS.button.primary, 'w-9 h-9 p-0 shrink-0')}
                                title="Adicionar sinal"
                                aria-label="Adicionar sinal"
                            >
                                <Plus size={16} />
                            </button>
                        </div>

                        {/* Estado da Fibra (Acesa / Apagada) — disponível apenas onde o sinal é criado */}
                        {hasLocalSignals && (
                            <div className="pt-2.5 border-t border-[var(--ds-border-default)] space-y-2">
                                <span className={cn(DS.text.label, 'block')}>Estado da Fibra</span>
                                <div className="grid grid-cols-2 gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setIsLit(true)}
                                        className={cn(
                                            'h-10 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98]',
                                            isLit
                                                ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 shadow-sm'
                                                : 'bg-[var(--ds-surface-card)] border-[var(--ds-border-default)] text-[var(--ds-text-secondary)] hover:text-[var(--ds-text-primary)]'
                                        )}
                                    >
                                        <Lightbulb size={15} />
                                        <span>Acesa</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setIsLit(false)}
                                        className={cn(
                                            'h-10 px-3 rounded-lg border text-xs font-bold flex items-center justify-center gap-2 transition-all active:scale-[0.98]',
                                            !isLit
                                                ? 'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-primary)] text-[var(--ds-text-accent)] shadow-sm'
                                                : 'bg-[var(--ds-surface-card)] border-[var(--ds-border-default)] text-[var(--ds-text-secondary)] hover:text-[var(--ds-text-primary)]'
                                        )}
                                    >
                                        <LightbulbOff size={15} />
                                        <span>Apagada</span>
                                    </button>
                                </div>
                                <p className="text-[11px] text-[var(--ds-text-muted)] leading-snug">
                                    {isLit
                                        ? 'Fibra alimentada com luz — todas as fibras conectadas a esta também ficarão acesas.'
                                        : 'Fibra identificada sem luz (ex.: reserva ou ainda não ativada).'}
                                </p>
                            </div>
                        )}
                    </div>
                </div>

                {/* Rodapé */}
                <div className="px-5 py-3 border-t border-[var(--ds-border-default)] flex items-center gap-2.5 shrink-0">
                    <button
                        type="button"
                        onClick={onClose}
                        className={cn(DS.button.neutral, 'flex-1 py-2.5 text-xs')}
                    >
                        Cancelar
                    </button>
                    <button
                        type="button"
                        onClick={handleSave}
                        className={cn(DS.button.primary, 'flex-1 py-2.5 text-xs')}
                    >
                        <Save size={ICON_SIZES.sm} />
                        <span>Salvar</span>
                    </button>
                </div>
            </div>
        </div>
    );
};

export default SignalModal;
