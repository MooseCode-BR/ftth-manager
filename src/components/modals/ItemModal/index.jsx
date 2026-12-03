/*
 * Modal unificado para criação e edição de itens, estilizado com o Design System centralizado.
 * Abre como sub-drawer lateral direito (de cima a baixo) com animação suave
 * de entrada (direita -> esquerda) e saída (esquerda -> direita).
 */

import React, { useState, useEffect, useRef } from 'react';
import { Trash2, Settings2, Layers, PenLine, Tag, X, ChevronDown, Plus, Save, Check, FileText } from 'lucide-react';

import { ITEM_TYPES, OBJECT_ICONS } from '../../../config/constants';
import { sanitizeSpecs } from '../../../config/itemSpecifications';
import { RightSubDrawer } from '../../ModalPortal';
import SpecificationsFields from '../../SpecificationsFields';
import { DS, ICON_SIZES, cn } from '../../../theme/designSystem';

const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};

const ItemModal = ({
    isOpen = true,
    mode = 'create',
    config,
    standards,
    nodeColorSettings = EMPTY_OBJECT,
    title,
    initialValue,
    initialColor,
    initialIcon,
    initialType,
    initialPorts = 0,
    initialUplinks = 4,
    initialInterfaces,
    showColorPicker,
    favoriteColors = EMPTY_ARRAY,
    availableTags = EMPTY_ARRAY,
    initialTags = EMPTY_ARRAY,
    initialSpecs = EMPTY_OBJECT,
    onConfirm,
    onCancel,
}) => {
    // Mantém snapshot dos metadados ativos para não "piscar" vazio durante os 300ms de slide-out
    const snapshotRef = useRef({
        mode,
        config,
        title,
        initialType,
        availableTags,
    });

    if (isOpen) {
        snapshotRef.current = {
            mode,
            config,
            title,
            initialType,
            availableTags,
        };
    }

    const activeSnapshot = snapshotRef.current;
    const isCreate = activeSnapshot.mode === 'create';
    const isEdit = !isCreate;
    const activeConfig = activeSnapshot.config;
    const activeAvailableTags = activeSnapshot.availableTags || [];

    const [type, setType] = useState(isCreate ? activeConfig?.itemType : (activeSnapshot.initialType || null));
    const activeType = isCreate ? activeConfig?.itemType : type;
    const itemConfig = ITEM_TYPES[activeType] || {};

    const isOLT = activeType === 'OLT';
    const isDIO = activeType === 'DIO';
    const isCable = isCreate ? activeConfig?.mode === 'CABLE' : (activeType === 'CABLE');
    const isSplitter = isCreate ? activeConfig?.mode === 'SPLITTER' : (activeType === 'SPLITTER');
    const isNode = isCreate ? activeConfig?.mode === 'NODE' : (itemConfig.category === 'NODE');
    const isPassiveContainer = isNode && ['CEO', 'CTO', 'POP', 'TOWER', 'POST'].includes(activeType);
    const isObject = activeType === 'OBJECT';
    const editCanChangeType = isEdit && activeType && ['POP', 'CEO', 'CTO', 'TOWER', 'POST', 'OBJECT'].includes(activeType);

    const [name, setName] = useState(isCreate ? (activeConfig?.defaultName || '') : (initialValue || ''));
    const [ports, setPorts] = useState(isCreate ? (activeConfig?.defaultPorts || 0) : (initialPorts || 0));
    const [uplinks, setUplinks] = useState(isCreate ? 4 : (initialUplinks || 4));
    const [manualInterfaces, setManualInterfaces] = useState(() => {
        if (initialInterfaces && initialInterfaces.length > 0) return initialInterfaces;
        return isDIO ? [{ name: 'Card 1', portCount: 12 }] : [{ name: 'Slot 0', portCount: 16 }];
    });
    const [color, setColor] = useState(() => {
        if (isCreate) {
            return (nodeColorSettings && activeConfig?.itemType && nodeColorSettings[activeConfig.itemType])
                || ITEM_TYPES[activeConfig?.itemType]?.defaultColor || '#000000';
        }
        return initialColor || '#334155';
    });
    const [cableColor, setCableColor] = useState(isCreate ? '#334155' : (initialColor || '#334155'));
    const [selectedIcon, setSelectedIcon] = useState(isCreate ? 'MapPin' : (initialIcon || 'MapPin'));
    const [itemTags, setItemTags] = useState(initialTags || []);
    const [tagInput, setTagInput] = useState('');
    const [showTagSuggestions, setShowTagSuggestions] = useState(false);
    const [specs, setSpecs] = useState(isCreate ? {} : { ...(initialSpecs || {}) });
    const [initialNote, setInitialNote] = useState('');
    const resolvedSpecType = isCable ? 'CABLE' : isSplitter ? 'SPLITTER' : activeType;

    // Sincroniza estado interno apenas quando o drawer abre (false -> true)
    const wasOpenRef = useRef(false);
    useEffect(() => {
        if (!isOpen) {
            wasOpenRef.current = false;
            return;
        }
        if (wasOpenRef.current) return;
        wasOpenRef.current = true;

        const creating = mode === 'create';
        const resolvedType = creating ? config?.itemType : (initialType || null);
        const resolvedIsDIO = resolvedType === 'DIO';
        const resolvedIsCable = creating ? config?.mode === 'CABLE' : (resolvedType === 'CABLE');
        const resolvedPorts = creating ? (config?.defaultPorts || 0) : (initialPorts || 0);

        setType(resolvedType);
        setName(creating ? (config?.defaultName || '') : (initialValue || ''));
        setPorts(resolvedPorts);
        setUplinks(creating ? 4 : (initialUplinks || 4));

        if (initialInterfaces && initialInterfaces.length > 0) {
            setManualInterfaces(initialInterfaces);
        } else {
            setManualInterfaces(
                resolvedIsDIO
                    ? [{ name: 'Card 1', portCount: 12 }]
                    : [{ name: 'Slot 0', portCount: 16 }]
            );
        }

        if (creating) {
            const defColor = (nodeColorSettings && config?.itemType && nodeColorSettings[config.itemType])
                || ITEM_TYPES[config?.itemType]?.defaultColor || '#000000';
            setColor(defColor);
            setCableColor((resolvedIsCable && standards && standards[resolvedPorts]) || '#334155');
            setSelectedIcon('MapPin');
            setItemTags([]);
            setSpecs({});
            setInitialNote('');
        } else {
            setColor(initialColor || '#334155');
            setCableColor(initialColor || '#334155');
            setSelectedIcon(initialIcon || 'MapPin');
            setItemTags(initialTags || []);
            setSpecs({ ...(initialSpecs || {}) });
            setInitialNote('');
        }

        setTagInput('');
        setShowTagSuggestions(false);
    }, [isOpen]);

    useEffect(() => {
        if (isOpen && isCable && standards && standards[ports]) {
            setCableColor(standards[ports]);
        }
    }, [ports, isCable, standards, isOpen]);

    // --- HANDLERS DE TAGS ---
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

    const addInterfaceSlot = () => {
        const nextIdx = manualInterfaces.length;
        setManualInterfaces([
            ...manualInterfaces,
            { name: isDIO ? `Card ${nextIdx + 1}` : `Slot ${nextIdx}`, portCount: isDIO ? 12 : 16 },
        ]);
    };

    const updateInterfaceSlot = (index, field, value) => {
        const newList = [...manualInterfaces];
        newList[index] = { ...newList[index], [field]: value };
        setManualInterfaces(newList);
    };

    const removeInterfaceSlot = (index) => {
        setManualInterfaces(manualInterfaces.filter((_, i) => i !== index));
    };

    const handleConfirm = () => {
        if (!onConfirm) return;
        const cleanedSpecs = sanitizeSpecs(specs, resolvedSpecType);
        if (isCreate) {
            const supportsInitialNote = (isNode && !isObject) || isCable;
            const trimmedNote = supportsInitialNote ? initialNote.trim() : '';
            onConfirm({
                name,
                ports,
                uplinks,
                manualInterfaces,
                cableColor,
                nodeColor: color,
                iconType: isObject ? selectedIcon : null,
                tags: itemTags,
                specs: cleanedSpecs,
                notes: trimmedNote || undefined,
            });
        } else {
            const resolvedColor = isCable ? cableColor : color;
            const iconToSave = isObject ? selectedIcon : null;
            onConfirm(name, resolvedColor, iconToSave, type, ports, uplinks, manualInterfaces, itemTags, cleanedSpecs);
        }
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

    const HeaderIcon = isEdit ? PenLine : (ITEM_TYPES[activeType]?.icon || Settings2);
    const eyebrowLabel = isEdit ? 'Edição' : 'Novo Item';
    const headerTitle = isEdit
        ? (activeSnapshot.title || 'Editar Item')
        : (isCable
            ? 'Configurar Cabo'
            : isSplitter
                ? 'Configurar Splitter'
                : `Novo ${ITEM_TYPES[activeType]?.label?.split(' ')[0] || 'Item'}`);

    return (
        <RightSubDrawer isOpen={isOpen} onClose={onCancel}>
            {/* Cabeçalho padronizado */}
            <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                <div className={DS.card.accentBar} />
                <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                            <HeaderIcon size={ICON_SIZES.md} />
                        </div>
                        <div className="min-w-0">
                            <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                {eyebrowLabel}
                            </span>
                            <h3
                                className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate"
                                title={headerTitle}
                            >
                                {headerTitle}
                            </h3>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={onCancel}
                        className={DS.button.iconSurface}
                        title="Fechar"
                        aria-label="Fechar modal"
                    >
                        <X size={ICON_SIZES.lg} />
                    </button>
                </div>
            </div>

            {/* Corpo rolável */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
                {/* Bloco Principal: Tipo & Identificação */}
                <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-3.5 shadow-sm">
                    {isEdit && editCanChangeType && (
                        <div>
                            <label className={cn(DS.text.label, 'block mb-1.5')}>Tipo do Equipamento</label>
                            <select
                                className={DS.input.base}
                                value={type || ''}
                                onChange={(e) => setType(e.target.value)}
                            >
                                {Object.entries(ITEM_TYPES)
                                    .filter(([, cfg]) => cfg.category === 'NODE')
                                    .map(([key, cfg]) => (
                                        <option key={key} value={key}>
                                            {cfg.label}
                                        </option>
                                    ))}
                            </select>
                        </div>
                    )}

                    <div>
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Identificação</label>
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
                            placeholder="Nome ou código do item..."
                        />
                    </div>
                </div>

                {/* Sistema de Tags */}
                {(isNode || isCable || isObject) && (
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
                )}

                {/* Cor do Nó */}
                {isNode && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-2.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block')}>Cor no Mapa</label>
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
                        {favoriteColors && favoriteColors.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {favoriteColors.map((fav, idx) => (
                                    <button
                                        key={`${fav}-${idx}`}
                                        type="button"
                                        onClick={() => setColor(fav)}
                                        className={cn(
                                            'w-6 h-6 rounded-full border transition-transform hover:scale-110',
                                            color.toLowerCase() === String(fav).toLowerCase()
                                                ? 'border-[var(--ds-brand-primary)] ring-2 ring-[var(--ds-brand-primary)]/40'
                                                : 'border-[var(--ds-border-default)]'
                                        )}
                                        style={{ backgroundColor: fav }}
                                        title={fav}
                                    />
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {/* Fibras + Cor do Cabo */}
                {isCable && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-3.5 shadow-sm">
                        <div>
                            <label className={cn(DS.text.label, 'block mb-1.5')}>Quantidade de Fibras</label>
                            <input
                                type="number"
                                className={DS.input.base}
                                value={ports}
                                onChange={(e) => setPorts(e.target.value)}
                            />
                        </div>
                        <div>
                            <label className={cn(DS.text.label, 'block mb-1.5')}>Cor do Cabo</label>
                            <div className="flex items-center gap-2.5">
                                <input
                                    type="color"
                                    className="h-10 w-12 rounded-lg border border-[var(--ds-border-default)] bg-[var(--ds-surface-input)] p-1 cursor-pointer shrink-0"
                                    value={cableColor}
                                    onChange={(e) => setCableColor(e.target.value)}
                                />
                                <input
                                    type="text"
                                    value={cableColor}
                                    onChange={(e) => setCableColor(e.target.value)}
                                    className={cn(DS.input.base, 'font-mono uppercase')}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* Interfaces OLT / DIO */}
                {(isOLT || isDIO) && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-3 shadow-sm">
                        <div className="flex items-center justify-between">
                            <label className={cn(DS.text.label, 'flex items-center gap-1.5')}>
                                <Layers size={12} className="text-[var(--ds-text-accent)]" />
                                <span>{isOLT ? 'Interfaces PON' : 'Bandejas / Cards'}</span>
                            </label>
                            <span className="text-[10px] font-mono text-[var(--ds-text-muted)]">
                                {manualInterfaces.length} {manualInterfaces.length === 1 ? 'item' : 'itens'}
                            </span>
                        </div>

                        <div className="space-y-2">
                            {manualInterfaces.map((iface, idx) => (
                                <div key={idx} className="flex items-center gap-2">
                                    <input
                                        className={cn(DS.input.base, 'flex-1 py-2 text-xs')}
                                        value={iface.name}
                                        onChange={(e) => updateInterfaceSlot(idx, 'name', e.target.value)}
                                        placeholder={isOLT ? 'Slot' : 'Card'}
                                    />
                                    <input
                                        type="number"
                                        className={cn(DS.input.base, 'w-20 py-2 text-xs text-center')}
                                        value={iface.portCount}
                                        onChange={(e) => updateInterfaceSlot(idx, 'portCount', e.target.value)}
                                        title="Portas"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removeInterfaceSlot(idx)}
                                        className="w-9 h-9 rounded-lg border border-[var(--ds-border-default)] bg-[var(--ds-surface-subtle)] text-[var(--ds-text-muted)] hover:text-red-500 hover:border-red-500/40 flex items-center justify-center transition-colors shrink-0"
                                        title="Remover"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                </div>
                            ))}
                        </div>

                        <button
                            type="button"
                            onClick={addInterfaceSlot}
                            className={cn(DS.button.outline, 'w-full py-2 text-xs')}
                        >
                            <Plus size={14} />
                            <span>Adicionar {isOLT ? 'Placa' : 'Card'}</span>
                        </button>
                    </div>
                )}

                {/* Uplinks OLT */}
                {isOLT && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Uplinks / Auxiliares</label>
                        <input
                            type="number"
                            className={DS.input.base}
                            value={uplinks}
                            onChange={(e) => setUplinks(e.target.value)}
                        />
                    </div>
                )}

                {/* Ratio Splitter */}
                {isSplitter && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Ratio do Splitter</label>
                        <select
                            className={DS.input.base}
                            value={ports}
                            onChange={(e) => setPorts(e.target.value)}
                        >
                            <option value="2">1:2</option>
                            <option value="4">1:4</option>
                            <option value="8">1:8</option>
                            <option value="16">1:16</option>
                            <option value="32">1:32</option>
                            <option value="64">1:64</option>
                        </select>
                    </div>
                )}

                {/* Ícone do Objeto */}
                {isObject && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 space-y-2.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block')}>Ícone do Objeto</label>
                        <div className="grid grid-cols-5 gap-2">
                            {OBJECT_ICONS.map((opt) => {
                                const isSelected = selectedIcon === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setSelectedIcon(opt.id)}
                                        className={cn(
                                            'flex flex-col items-center justify-center p-2.5 rounded-lg border transition-all',
                                            isSelected
                                                ? 'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-primary)] text-[var(--ds-text-accent)] shadow-sm'
                                                : 'bg-[var(--ds-surface-subtle)] border-[var(--ds-border-default)] text-[var(--ds-text-secondary)] hover:text-[var(--ds-text-primary)] hover:border-[var(--ds-border-strong)]'
                                        )}
                                        title={opt.label}
                                    >
                                        {React.createElement(opt.icon, { size: 18 })}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* Portas (outros ativos: Switch, Router, Camera, etc.) */}
                {!isPassiveContainer && !isCable && !isSplitter && !isOLT && !isDIO && !isObject && !isNode && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm">
                        <label className={cn(DS.text.label, 'block mb-1.5')}>Quantidade de Portas</label>
                        <input
                            type="number"
                            className={DS.input.base}
                            value={ports}
                            onChange={(e) => setPorts(e.target.value)}
                        />
                    </div>
                )}

                {/* Especificações Técnicas (disponível na criação e edição, exceto OBJECT) */}
                {!isObject && (
                    <SpecificationsFields
                        itemType={resolvedSpecType}
                        specs={specs}
                        onChange={setSpecs}
                    />
                )}

                {/* Anotação Inicial (somente na criação de itens de mapa — nós exceto OBJECT e cabos; itens internos não possuem anotações) */}
                {isCreate && ((isNode && !isObject) || isCable) && (
                    <div className="rounded-xl border border-[var(--ds-border-default)] bg-[var(--ds-surface-card)] p-3.5 shadow-sm space-y-1.5">
                        <label className={cn(DS.text.label, 'flex items-center gap-1.5')}>
                            <FileText size={12} className="text-[var(--ds-text-accent)]" />
                            <span>Anotação inicial (opcional)</span>
                        </label>
                        <textarea
                            rows={3}
                            className={cn(DS.input.base, 'py-2.5 text-sm resize-y min-h-[76px]')}
                            placeholder="Observações de campo, referências, detalhes de instalação..."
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
                    {isCreate ? <Check size={ICON_SIZES.sm} /> : <Save size={ICON_SIZES.sm} />}
                    <span>{isCreate ? 'Confirmar' : 'Salvar'}</span>
                </button>
            </div>
        </RightSubDrawer>
    );
};

export default ItemModal;
