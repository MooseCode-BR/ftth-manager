/*
 * Modal de criação e edição de Áreas estilizado com o Design System centralizado.
 * Abre como sub-drawer lateral direito (sem backdrop escuro para permitir
 * visualização ao vivo da área no mapa) com animação suave de entrada e saída.
 */

import React, { useState, useEffect, useRef } from 'react';
import { Hexagon, Tag, X, ChevronDown, Minus, Check, FileText } from 'lucide-react';
import { sanitizeSpecs } from '../../config/itemSpecifications';
import { RightSubDrawer } from '../ModalPortal';
import SpecificationsFields from '../SpecificationsFields';
import { DS, ICON_SIZES, cn } from '../../theme/designSystem';

const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};

const AreaModal = ({
    isOpen = true,
    isEditing = false,
    initialValue = '',
    initialColor = '#3b82f6',
    initialColorOpacity = 100,
    initialFillColor = '#3b82f6',
    initialFillOpacity = 40,
    availableTags = EMPTY_ARRAY,
    initialTags = EMPTY_ARRAY,
    initialSpecs = EMPTY_OBJECT,
    onConfirm,
    onCancel,
    onLiveUpdate,
}) => {
    const snapshotTagsRef = useRef(availableTags);
    if (isOpen) {
        snapshotTagsRef.current = availableTags;
    }
    const activeAvailableTags = snapshotTagsRef.current || [];

    const [name, setName] = useState(initialValue);
    const [color, setColor] = useState(initialColor);
    const [colorOpacity, setColorOpacity] = useState(initialColorOpacity != null ? initialColorOpacity : 100);
    const [fillColor, setFillColor] = useState(initialFillColor);
    const [fillOpacity, setFillOpacity] = useState(initialFillOpacity != null ? initialFillOpacity : 40);

    const [itemTags, setItemTags] = useState(initialTags || []);
    const [tagInput, setTagInput] = useState('');
    const [showTagSuggestions, setShowTagSuggestions] = useState(false);
    const [isMinimized, setIsMinimized] = useState(false);
    const [specs, setSpecs] = useState(isEditing ? { ...(initialSpecs || {}) } : {});
    const [initialNote, setInitialNote] = useState('');

    // Sincroniza estado apenas quando o drawer abre (false -> true)
    const wasOpenRef = useRef(false);
    useEffect(() => {
        if (!isOpen) {
            wasOpenRef.current = false;
            setIsMinimized(false);
            return;
        }
        if (wasOpenRef.current) return;
        wasOpenRef.current = true;

        setName(initialValue || '');
        setColor(initialColor || '#3b82f6');
        setColorOpacity(initialColorOpacity != null ? initialColorOpacity : 100);
        setFillColor(initialFillColor || '#3b82f6');
        setFillOpacity(initialFillOpacity != null ? initialFillOpacity : 40);
        setItemTags(initialTags || []);
        setSpecs(isEditing ? { ...(initialSpecs || {}) } : {});
        setInitialNote('');
        setTagInput('');
        setShowTagSuggestions(false);
        setIsMinimized(false);
    }, [isOpen]);

    // Atualiza pré-visualização no mapa apenas enquanto o modal estiver aberto
    useEffect(() => {
        if (isOpen && onLiveUpdate) {
            onLiveUpdate({
                name,
                color,
                colorOpacity: parseInt(colorOpacity, 10),
                fillColor,
                fillOpacity: parseInt(fillOpacity, 10),
                tags: itemTags,
            });
        }
    }, [isOpen, name, color, colorOpacity, fillColor, fillOpacity, itemTags]);

    const handleAddTag = (tagText) => {
        const val = tagText.trim().toUpperCase();
        if (!val) return;
        if (itemTags.some((t) => (t.name || '').toUpperCase() === val)) {
            setTagInput('');
            setShowTagSuggestions(false);
            return;
        }
        const existing = activeAvailableTags.find((t) => (t.name || '').toUpperCase() === val);
        if (existing) {
            setItemTags([...itemTags, { id: existing.id, name: existing.name }]);
        } else {
            setItemTags([...itemTags, { id: `temp_${Date.now()}`, name: val, isNew: true }]);
        }
        setTagInput('');
        setShowTagSuggestions(false);
    };

    const removeTag = (idToRemove) => {
        setItemTags(itemTags.filter((t) => t.id !== idToRemove));
    };

    const handleConfirm = () => {
        if (!onConfirm) return;
        const cleanedSpecs = sanitizeSpecs(specs, 'AREA');
        const trimmedNote = !isEditing ? initialNote.trim() : '';
        onConfirm({
            name,
            color,
            colorOpacity: parseInt(colorOpacity, 10),
            fillColor,
            fillOpacity: parseInt(fillOpacity, 10),
            tags: itemTags,
            specs: cleanedSpecs,
            notes: trimmedNote || undefined,
        });
    };

    const normalizedInput = tagInput.trim().toUpperCase();
    const filteredSuggestions = activeAvailableTags.filter((t) => {
        if (!t || !t.name) return false;
        const tagName = t.name.toUpperCase();
        const matchesSearch = tagName.includes(normalizedInput);
        const isNotAddedYet = !itemTags.some((ext) => (ext.name || '').toUpperCase() === tagName);
        return matchesSearch && isNotAddedYet;
    });
    const exactMatchExists = activeAvailableTags.some((t) => (t.name || '').toUpperCase() === normalizedInput);

    return (
        <>
            {/* Botão flutuante quando minimizado para visualizar o mapa */}
            {isOpen && isMinimized && (
                <div className="fixed top-24 right-4 md:right-6 z-[1200] pointer-events-auto">
                    <button
                        type="button"
                        onClick={() => setIsMinimized(false)}
                        className="w-12 h-12 rounded-full bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] shadow-xl border border-black/15 hover:bg-[var(--ds-brand-primary-hover)] transition-all flex items-center justify-center active:scale-95"
                        title="Restaurar Configuração da Área"
                        aria-label="Restaurar Configuração da Área"
                    >
                        <Hexagon size={22} />
                    </button>
                </div>
            )}

            <RightSubDrawer
                isOpen={isOpen && !isMinimized}
                onClose={onCancel}
                showBackdrop={false}
            >
                {/* Cabeçalho padronizado */}
                <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                    <div className={DS.card.accentBar} />
                    <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                <Hexagon size={ICON_SIZES.md} />
                            </div>
                            <div className="min-w-0">
                                <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                    Polígono / Área
                                </span>
                                <h3 className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate">
                                    Configurar Área
                                </h3>
                            </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => setIsMinimized(true)}
                                className={DS.button.iconSurface}
                                title="Minimizar para ver o mapa"
                                aria-label="Minimizar"
                            >
                                <Minus size={ICON_SIZES.md} />
                            </button>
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
                </div>

                {/* Corpo rolável */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                    {/* Nome da Área */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Nome da Área</label>
                        <input
                            autoFocus
                            className={DS.input.base}
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                    e.preventDefault();
                                    handleConfirm();
                                }
                            }}
                            placeholder="Ex: Área de Cobertura POP 1"
                        />
                    </div>

                    {/* Contorno */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-3 shadow-sm">
                        <span className={cn(DS.text.label, 'block text-[var(--ds-text-accent)]')}>Contorno</span>
                        <div className="flex items-center gap-2.5">
                            <input
                                type="color"
                                className="h-10 w-12 rounded-lg border border-[var(--ds-border-default)] bg-[var(--ds-surface-input)] p-1 cursor-pointer shrink-0"
                                value={color}
                                onChange={(e) => setColor(e.target.value)}
                            />
                            <input
                                type="text"
                                value={color}
                                onChange={(e) => setColor(e.target.value)}
                                className={cn(DS.input.base, 'font-mono uppercase')}
                            />
                        </div>
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className={DS.text.label}>Opacidade</span>
                                <span className="text-xs font-mono font-bold text-[var(--ds-text-primary)]">{colorOpacity}%</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="100"
                                className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-[var(--ds-surface-subtle)] accent-[var(--ds-brand-primary)]"
                                value={colorOpacity}
                                onChange={(e) => setColorOpacity(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Preenchimento */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-3 shadow-sm">
                        <span className={cn(DS.text.label, 'block text-[var(--ds-text-accent)]')}>Preenchimento</span>
                        <div className="flex items-center gap-2.5">
                            <input
                                type="color"
                                className="h-10 w-12 rounded-lg border border-[var(--ds-border-default)] bg-[var(--ds-surface-input)] p-1 cursor-pointer shrink-0"
                                value={fillColor}
                                onChange={(e) => setFillColor(e.target.value)}
                            />
                            <input
                                type="text"
                                value={fillColor}
                                onChange={(e) => setFillColor(e.target.value)}
                                className={cn(DS.input.base, 'font-mono uppercase')}
                            />
                        </div>
                        <div>
                            <div className="flex items-center justify-between mb-1.5">
                                <span className={DS.text.label}>Opacidade</span>
                                <span className="text-xs font-mono font-bold text-[var(--ds-text-primary)]">{fillOpacity}%</span>
                            </div>
                            <input
                                type="range"
                                min="0"
                                max="100"
                                className="w-full h-2 rounded-lg appearance-none cursor-pointer bg-[var(--ds-surface-subtle)] accent-[var(--ds-brand-primary)]"
                                value={fillOpacity}
                                onChange={(e) => setFillOpacity(e.target.value)}
                            />
                        </div>
                    </div>

                    {/* Tags */}
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-2.5 shadow-sm">
                        <label className={cn(DS.text.label, 'flex items-center gap-1.5')}>
                            <Tag size={12} className="text-[var(--ds-text-accent)]" />
                            <span>Tags</span>
                        </label>

                        {itemTags.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                                {itemTags.map((t) => (
                                    <span
                                        key={t.id}
                                        className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider bg-[var(--ds-brand-soft-bg)] text-[var(--ds-text-accent)] border border-[var(--ds-brand-soft-border)]"
                                    >
                                        <span>{t.name}</span>
                                        <button
                                            type="button"
                                            onClick={() => removeTag(t.id)}
                                            className="hover:text-red-500 transition-colors"
                                            aria-label={`Remover tag ${t.name}`}
                                        >
                                            <X size={12} />
                                        </button>
                                    </span>
                                ))}
                            </div>
                        )}

                        <div className="relative">
                            <div className="flex items-center">
                                <input
                                    type="text"
                                    className={cn(DS.input.base, 'pr-9')}
                                    placeholder="Selecione ou digite para criar..."
                                    value={tagInput}
                                    onChange={(e) => {
                                        setTagInput(e.target.value.toUpperCase());
                                        setShowTagSuggestions(true);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            e.preventDefault();
                                            handleAddTag(tagInput);
                                        }
                                    }}
                                    onClick={() => setShowTagSuggestions(true)}
                                    onFocus={() => setShowTagSuggestions(true)}
                                    onBlur={() => setTimeout(() => setShowTagSuggestions(false), 200)}
                                />
                                <button
                                    type="button"
                                    className="absolute right-2.5 text-[var(--ds-text-muted)] hover:text-[var(--ds-text-primary)] cursor-pointer transition-colors"
                                    onMouseDown={(e) => {
                                        e.preventDefault();
                                        setShowTagSuggestions(!showTagSuggestions);
                                    }}
                                    aria-label="Alternar sugestões de tags"
                                >
                                    <ChevronDown size={16} />
                                </button>
                            </div>

                            {showTagSuggestions && (
                                <div className="absolute top-full left-0 w-full bg-[var(--ds-surface-card)] border border-[var(--ds-border-default)] rounded-lg shadow-xl z-20 max-h-44 overflow-y-auto mt-1">
                                    {filteredSuggestions.map((t) => (
                                        <div
                                            key={t.id}
                                            className="px-3 py-2 hover:bg-[var(--ds-surface-subtle)] cursor-pointer text-xs text-[var(--ds-text-primary)] font-semibold transition-colors"
                                            onMouseDown={() => handleAddTag(t.name)}
                                        >
                                            {t.name.toUpperCase()}
                                        </div>
                                    ))}
                                    {filteredSuggestions.length === 0 && !normalizedInput && (
                                        <div className="px-3 py-2 text-xs text-[var(--ds-text-muted)] italic">
                                            Nenhuma tag disponível no projeto.
                                        </div>
                                    )}
                                    {normalizedInput && !exactMatchExists && (
                                        <div
                                            className="px-3 py-2 bg-[var(--ds-brand-soft-bg)] hover:opacity-90 cursor-pointer text-xs text-[var(--ds-text-accent)] font-bold border-t border-[var(--ds-border-default)]"
                                            onMouseDown={() => handleAddTag(normalizedInput)}
                                        >
                                            + Criar nova tag: &quot;{normalizedInput}&quot;
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Especificações Técnicas da Área */}
                    <SpecificationsFields
                        itemType="AREA"
                        specs={specs}
                        onChange={setSpecs}
                    />

                    {/* Anotação inicial (somente na criação) */}
                    {!isEditing && (
                        <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm space-y-1.5">
                            <label className={cn(DS.text.label, 'flex items-center gap-1.5')}>
                                <FileText size={12} className="text-[var(--ds-text-accent)]" />
                                <span>Anotação inicial (opcional)</span>
                            </label>
                            <textarea
                                rows={3}
                                className={cn(DS.input.base, 'py-2.5 text-sm resize-y min-h-[76px]')}
                                placeholder="Observações de campo, referências, cobertura..."
                                value={initialNote}
                                onChange={(e) => setInitialNote(e.target.value)}
                            />
                        </div>
                    )}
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
                        onClick={handleConfirm}
                        className={cn(DS.button.primary, 'flex-1 py-2.5 text-xs')}
                    >
                        <Check size={ICON_SIZES.sm} />
                        <span>Confirmar</span>
                    </button>
                </div>
            </RightSubDrawer>
        </>
    );
};

export default AreaModal;
