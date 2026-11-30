/*
 * Cards memoizados (Equipamentos, Cabos e Portas) da Bancada de Conexões.
 * Estilizados com o Design System centralizado (Light & Dark), posicionamento
 * acelerado por GPU (translate3d) e consultas O(1) sem travamentos.
 */

import React, { memo } from 'react';
import { ChevronDown, ChevronRight, GripHorizontal, RotateCw } from 'lucide-react';
import { ITEM_TYPES } from '../../../config/constants';
import { cn } from '../../../theme/designSystem';

export const getPortKey = (itemId, portIndex, side) => `${itemId}-${portIndex}-${side}`;

export const getPortDisplay = (info) => {
    if (typeof info.portIndex === 'string') {
        if (info.portIndex.endsWith('-TX')) return 'TX';
        if (info.portIndex.endsWith('-RX')) return 'RX';
    }
    if (info.item.type === 'SPLITTER') return info.isInput ? 'IN' : info.portIndex;
    if (info.item.type === 'OLT') {
        if (String(info.portIndex).startsWith('u-')) return 'U' + (parseInt(info.portIndex.split('-')[1], 10) + 1);
        if (String(info.portIndex).includes('-p-')) return parseInt(info.portIndex.split('-p-')[1], 10);
    }
    if (typeof info.portIndex === 'number') return info.portIndex + 1;
    if (typeof info.portIndex === 'string' && info.portIndex.includes('-p-')) {
        return parseInt(info.portIndex.split('-p-')[1], 10) + 1;
    }
    return '•';
};

// ============================================================================
// PORTA CIRCULAR (O(1) — sem cálculos de grafo por render)
// ============================================================================
export const PortCircle = memo(({
    portInfo,
    isConnected,
    isDragSource,
    isSpotlight,
    signalText,
    showTags,
    labelSide = 'right',
    cardRotation = 0,
    onPortSelect,
}) => {
    const key = getPortKey(portInfo.item.id, portInfo.portIndex, portInfo.side);

    const isBlackFiber = portInfo.color && (portInfo.color.id === 9 || portInfo.color.hex === '#000000');
    const isWhiteFiber = portInfo.color && (portInfo.color.id === 3 || portInfo.color.hex === '#f8fafc');

    let customStyle;
    let colorClass =
        'bg-slate-600 text-white border-slate-800/70 dark:bg-neutral-300 dark:text-neutral-950 dark:border-white/70';

    if (portInfo.color) {
        customStyle = { backgroundColor: portInfo.color.hex };
        colorClass = cn(
            isBlackFiber ? 'text-white border-neutral-500' : 'text-black',
            isWhiteFiber ? 'border-slate-500' : 'border-black/30'
        );
    } else if (portInfo.isPatchPanel) {
        colorClass = 'bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] border-black/30';
    } else if (portInfo.isInput) {
        colorClass = 'bg-emerald-500 text-black border-emerald-800/50';
    } else if (portInfo.isUplink) {
        colorClass = 'bg-sky-500 text-white border-sky-800/50';
    }

    const isDIOFront = (portInfo.item.type === 'DIO' || portInfo.item.name?.includes('DIO')) && portInfo.side === 'FRONT';
    const shouldShowLabel = showTags && !isDIOFront && Boolean(signalText);
    const normRot = ((cardRotation % 360) + 360) % 360;
    // Etiquetas: horizontal sempre de cabeça pra cima (0°); vertical sempre 90° anti-horário (-90°)
    const flipSignalPill = normRot === 90 || normRot === 180;

    return (
        <div className="relative flex items-center justify-center">
            <button
                type="button"
                data-port-key={key}
                style={customStyle}
                className={cn(
                    'relative w-6 h-6 rounded-full flex items-center justify-center text-[9px] font-black border shadow-sm select-none transition-transform duration-150 touch-none cursor-pointer',
                    colorClass,
                    isConnected && !isDragSource && !isSpotlight && 'ring-1 ring-[var(--ds-brand-primary)]/80',
                    isDragSource && 'scale-125 ring-2 ring-[var(--ds-brand-primary)] shadow-[0_0_12px_rgba(252,175,23,0.85)] z-10',
                    isSpotlight && !isDragSource && 'scale-115 ring-2 ring-[var(--ds-brand-primary)] shadow-[0_0_10px_rgba(252,175,23,0.75)] z-10',
                    !isDragSource && !isSpotlight && 'hover:scale-110 hover:ring-2 hover:ring-[var(--ds-brand-primary)]/70'
                )}
                onPointerDown={(e) => {
                    e.stopPropagation();
                }}
                onClick={(e) => {
                    e.stopPropagation();
                    onPortSelect(portInfo);
                }}
                title={`${portInfo.label}${isConnected ? ' (Conectado)' : ''}`}
            >
                <span
                    className="inline-block leading-none"
                    style={normRot ? { transform: `rotate(${-normRot}deg)` } : undefined}
                >
                    {getPortDisplay(portInfo)}
                </span>
            </button>

            {shouldShowLabel && (
                <div
                    className={cn('wb-signal-pill', labelSide === 'left' && 'wb-signal-pill-left')}
                    style={flipSignalPill ? { transform: 'translateY(-50%) rotate(180deg)' } : undefined}
                >
                    {signalText}
                </div>
            )}
        </div>
    );
});

PortCircle.displayName = 'PortCircle';

// ============================================================================
// CARD DE EQUIPAMENTO (OLT, DIO, SPLITTER, POE, SWITCH, ROUTER, ETC.)
// ============================================================================
export const DeviceCard = memo(({
    device,
    ports,
    position,
    rotation = 0,
    isCollapsed,
    collapsedCards,
    isDragging,
    dragSourceKey,
    spotlightKeys,
    connectionByPortKey,
    signalByPortKey,
    showTags,
    onToggleCard,
    onRotateCard,
    onStartNodeDrag,
    onPortSelect,
}) => {
    const isDIO = device.type === 'DIO';
    const isOLT = device.type === 'OLT';
    const isPOE = device.type === 'POE';
    const isSplitter = device.type === 'SPLITTER';
    const isWide = isDIO || isOLT || isPOE || isSplitter;
    const normRot = ((rotation % 360) + 360) % 360;
    const isSideways = normRot === 90 || normRot === 270;
    const uprightStyle = normRot ? { transform: `rotate(${-normRot}deg)` } : undefined;

    const accentColor = ITEM_TYPES[device.type]?.defaultColor || '#fcaf17';

    // Mapa local rápido para evitar `.find()` repetido dentro do render do card
    const portLookup = new Map();
    for (let i = 0; i < ports.length; i++) {
        const p = ports[i];
        portLookup.set(`${p.side}:${p.portIndex}`, p);
    }

    const renderPort = (portInfo, reactKey, labelSide = 'right') => {
        if (!portInfo) return null;
        const key = getPortKey(portInfo.item.id, portInfo.portIndex, portInfo.side);
        return (
            <PortCircle
                key={reactKey ?? key}
                portInfo={portInfo}
                isConnected={connectionByPortKey.has(key)}
                isDragSource={dragSourceKey === key}
                isSpotlight={Boolean(spotlightKeys && spotlightKeys.has(key))}
                signalText={signalByPortKey.get(key) || ''}
                showTags={showTags}
                labelSide={labelSide}
                cardRotation={normRot}
                onPortSelect={onPortSelect}
            />
        );
    };

    return (
        <div
            data-node-id={device.id}
            className={cn(
                'absolute left-0 top-0 overflow-visible select-none',
                isWide ? 'w-36' : 'w-24',
                isDragging ? 'z-30' : 'z-10'
            )}
            style={{
                transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
                willChange: isDragging ? 'transform' : undefined,
            }}
        >
            <div
                className={cn(
                    'w-full rounded-xl bg-slate-200 dark:bg-neutral-800 border shadow-lg overflow-visible',
                    isDragging
                        ? 'border-[var(--ds-brand-primary)] ring-2 ring-[var(--ds-brand-primary)]/50 shadow-2xl'
                        : 'border-slate-400/75 dark:border-neutral-600 hover:border-slate-500 dark:hover:border-neutral-500'
                )}
                style={normRot ? { transform: `rotate(${normRot}deg)`, transformOrigin: 'center center' } : undefined}
            >
            {/* Faixa superior discreta na cor do tipo */}
            <div
                className="h-1.5 w-full rounded-t-[11px]"
                style={{ backgroundColor: accentColor }}
            />

            {/* Cabeçalho arrastável (ergonômico para mouse e toque) */}
            <div
                className="px-2 py-2 bg-slate-300/75 dark:bg-neutral-700/80 border-b border-slate-400/50 dark:border-neutral-600 cursor-grab active:cursor-grabbing flex flex-col items-center gap-1 touch-none overflow-visible"
                style={{ borderBottomLeftRadius: isCollapsed ? 11 : 0, borderBottomRightRadius: isCollapsed ? 11 : 0 }}
                onPointerDown={(e) => onStartNodeDrag(e, device.id, false, true)}
            >
                <div className="w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleCard(device.id);
                            }}
                            className="w-5 h-5 rounded-md bg-white/75 hover:bg-white dark:bg-neutral-800 dark:hover:bg-neutral-600 text-[var(--ds-text-primary)] flex items-center justify-center shrink-0 transition-colors"
                            title={isCollapsed ? 'Expandir' : 'Recolher'}
                        >
                            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                        </button>
                        <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onRotateCard && onRotateCard(device.id, false, true);
                            }}
                            className="w-5 h-5 rounded-md bg-white/75 hover:bg-white dark:bg-neutral-800 dark:hover:bg-neutral-600 text-[var(--ds-text-primary)] flex items-center justify-center shrink-0 transition-colors"
                            title="Girar 90°"
                            aria-label="Girar card 90 graus"
                        >
                            <RotateCw size={11} />
                        </button>
                    </div>
                    <GripHorizontal size={12} className="text-slate-600 dark:text-neutral-300 opacity-70 shrink-0" />
                </div>

                <div
                    className={cn(
                        'w-full flex items-center justify-center overflow-visible',
                        isSideways && 'min-h-[48px]'
                    )}
                >
                    <div
                        className="flex flex-col items-center justify-center text-center"
                        style={uprightStyle}
                    >
                        <span className="text-[10px] font-extrabold break-words leading-tight text-[var(--ds-text-primary)] max-w-[96px]">
                            {device.name}
                        </span>
                        <span className="text-[7px] font-brand uppercase tracking-wider text-slate-700 dark:text-neutral-300 leading-none mt-0.5">
                            {device.type}
                        </span>
                    </div>
                </div>
            </div>

            {/* Corpo de portas */}
            {!isCollapsed && (
                <div className="p-2 flex flex-col items-center gap-2 overflow-visible">
                    {isDIO && device.cards && device.cards.length > 0 ? (
                        device.cards.map((card, cIdx) => {
                            const cardId = `dio-${device.id}-card-${cIdx}`;
                            const isCardCollapsed = collapsedCards.has(cardId);
                            return (
                                <div
                                    key={cIdx}
                                    className="w-full rounded-lg border border-slate-400/60 dark:border-neutral-600 bg-slate-100/90 dark:bg-neutral-900/70 overflow-visible"
                                >
                                    <button
                                        type="button"
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onToggleCard(cardId);
                                        }}
                                        className={cn(
                                            'w-full px-2 py-1 bg-slate-300/70 hover:bg-slate-300 dark:bg-neutral-700/80 dark:hover:bg-neutral-700 text-[9px] font-bold text-[var(--ds-text-primary)] flex justify-between items-center transition-colors',
                                            isCardCollapsed ? 'rounded-[7px]' : 'rounded-t-[7px]',
                                            isSideways && 'min-h-[30px]'
                                        )}
                                    >
                                        <span className="truncate inline-block" style={uprightStyle}>{card.name}</span>
                                        {isCardCollapsed ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
                                    </button>
                                    {!isCardCollapsed && (
                                        <div className="p-1.5 space-y-1.5 overflow-visible">
                                            {Array.from({ length: card.portCount }).map((_, i) => {
                                                const pStr = `c-${cIdx}-p-${i}`;
                                                const front = portLookup.get(`FRONT:${pStr}`);
                                                const back = portLookup.get(`BACK:${pStr}`);
                                                return (
                                                    <div key={i} className="flex justify-between gap-1.5 w-full px-0.5 items-center overflow-visible">
                                                        {renderPort(front, `f-${i}`)}
                                                        <div className="flex-1 h-px border-t border-dashed border-slate-400 dark:border-neutral-500" />
                                                        {renderPort(back, `b-${i}`)}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    ) : isOLT ? (
                        <div className="w-full flex flex-col gap-2 overflow-visible">
                            {device.uplinkCount > 0 && (
                                <div className="w-full rounded-lg border border-slate-400/60 dark:border-neutral-600 bg-slate-100/90 dark:bg-neutral-900/70 overflow-visible">
                                    <button
                                        type="button"
                                        onPointerDown={(e) => e.stopPropagation()}
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            onToggleCard(`olt-${device.id}-uplinks`);
                                        }}
                                        className={cn(
                                            'w-full px-2 py-1 bg-slate-300/70 hover:bg-slate-300 dark:bg-neutral-700/80 dark:hover:bg-neutral-700 text-[9px] font-bold text-[var(--ds-text-primary)] flex justify-between items-center transition-colors',
                                            collapsedCards.has(`olt-${device.id}-uplinks`) ? 'rounded-[7px]' : 'rounded-t-[7px]',
                                            isSideways && 'min-h-[30px]'
                                        )}
                                    >
                                        <span className="inline-block" style={uprightStyle}>Uplinks</span>
                                        {collapsedCards.has(`olt-${device.id}-uplinks`) ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
                                    </button>
                                    {!collapsedCards.has(`olt-${device.id}-uplinks`) && (
                                        <div className="p-1.5 flex flex-col items-center gap-1.5 overflow-visible">
                                            {Array.from({ length: device.uplinkCount }).map((_, i) => {
                                                const pStr = `u-${i}`;
                                                if (device.portConfigs?.[pStr] === 'duplex') {
                                                    const txPort = portLookup.get(`A:${pStr}-TX`);
                                                    const rxPort = portLookup.get(`A:${pStr}-RX`);
                                                    return (
                                                        <div
                                                            key={i}
                                                            className="flex flex-col items-center gap-1 border border-slate-400/60 dark:border-neutral-600 rounded-md p-1 bg-slate-200/70 dark:bg-neutral-800 w-full overflow-visible"
                                                        >
                                                            <span className="text-[8px] font-bold text-[var(--ds-text-muted)] inline-block" style={uprightStyle}>U{i + 1}</span>
                                                            <div className="flex gap-1.5 justify-center overflow-visible">
                                                                {renderPort(txPort, `tx-${i}`)}
                                                                {renderPort(rxPort, `rx-${i}`)}
                                                            </div>
                                                        </div>
                                                    );
                                                }
                                                return renderPort(portLookup.get(`A:${pStr}`), `u-${i}`);
                                            })}
                                        </div>
                                    )}
                                </div>
                            )}

                            {device.interfaces?.map((iface, idx) => {
                                const ifaceId = `olt-${device.id}-iface-${idx}`;
                                const isIfaceCollapsed = collapsedCards.has(ifaceId);
                                return (
                                    <div
                                        key={idx}
                                        className="w-full rounded-lg border border-slate-400/60 dark:border-neutral-600 bg-slate-100/90 dark:bg-neutral-900/70 overflow-visible"
                                    >
                                        <button
                                            type="button"
                                            onPointerDown={(e) => e.stopPropagation()}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                onToggleCard(ifaceId);
                                            }}
                                            className={cn(
                                                'w-full px-2 py-1 bg-slate-300/70 hover:bg-slate-300 dark:bg-neutral-700/80 dark:hover:bg-neutral-700 text-[9px] font-bold text-[var(--ds-text-primary)] flex justify-between items-center transition-colors',
                                                isIfaceCollapsed ? 'rounded-[7px]' : 'rounded-t-[7px]',
                                                isSideways && 'min-h-[30px]'
                                            )}
                                        >
                                            <span className="truncate inline-block" style={uprightStyle}>{iface.name}</span>
                                            {isIfaceCollapsed ? <ChevronRight size={10} /> : <ChevronDown size={10} />}
                                        </button>
                                        {!isIfaceCollapsed && (
                                            <div className="p-1.5 flex flex-col items-center gap-1.5 overflow-visible">
                                                {Array.from({ length: iface.portCount }).map((_, p) => {
                                                    const pStr = `i-${idx}-p-${p}`;
                                                    if (device.portConfigs?.[pStr] === 'duplex') {
                                                        const txPort = portLookup.get(`A:${pStr}-TX`);
                                                        const rxPort = portLookup.get(`A:${pStr}-RX`);
                                                        return (
                                                            <div
                                                                key={p}
                                                                className="flex flex-col items-center gap-1 border border-slate-400/60 dark:border-neutral-600 rounded-md p-1 bg-slate-200/70 dark:bg-neutral-800 w-full overflow-visible"
                                                            >
                                                                <span className="text-[8px] font-bold text-[var(--ds-text-muted)] inline-block" style={uprightStyle}>PON {p}</span>
                                                                <div className="flex gap-1.5 justify-center overflow-visible">
                                                                    {renderPort(txPort, `tx-${p}`)}
                                                                    {renderPort(rxPort, `rx-${p}`)}
                                                                </div>
                                                            </div>
                                                        );
                                                    }
                                                    return renderPort(portLookup.get(`A:${pStr}`), `pon-${p}`);
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    ) : isDIO ? (
                        Array.from({ length: device.ports || 0 }).map((_, i) => {
                            const front = portLookup.get(`FRONT:${i}`);
                            const back = portLookup.get(`BACK:${i}`);
                            return (
                                <div key={i} className="flex justify-between gap-1.5 w-full px-0.5 items-center overflow-visible">
                                    {renderPort(front, `f-${i}`)}
                                    <div className="flex-1 h-px border-t border-dashed border-slate-400 dark:border-neutral-500" />
                                    {renderPort(back, `b-${i}`)}
                                </div>
                            );
                        })
                    ) : isPOE ? (
                        Array.from({ length: device.ports || 1 }).map((_, i) => {
                            const poe = portLookup.get(`POE:${i}`);
                            const lan = portLookup.get(`LAN:${i}`);
                            return (
                                <div key={i} className="flex justify-between gap-1.5 w-full px-0.5 items-center overflow-visible">
                                    {renderPort(poe, `poe-${i}`)}
                                    <div className="flex-1 h-px border-t border-dashed border-slate-400 dark:border-neutral-500" />
                                    {renderPort(lan, `lan-${i}`)}
                                </div>
                            );
                        })
                    ) : isSplitter ? (
                        (() => {
                            const inPort = portLookup.get('A:0');
                            const outputPorts = [];
                            for (let i = 1; i < (device.ports || 0); i++) {
                                const out = portLookup.get(`A:${i}`);
                                if (out) outputPorts.push(out);
                            }
                            const count = outputPorts.length;
                            const portSize = 24;
                            const gap = 6;
                            const totalHeight = count > 0 ? count * portSize + (count - 1) * gap : portSize;
                            const midY = totalHeight / 2;

                            return (
                                <div className="flex items-center justify-between w-full px-1 overflow-visible">
                                    {/* Coluna esquerda: Porta IN centralizada verticalmente */}
                                    <div className="flex items-center justify-center shrink-0 overflow-visible">
                                        {renderPort(inPort, 'splitter-in', 'left')}
                                    </div>

                                    {/* Tracejados conectando IN às saídas 1..N */}
                                    {count > 0 && (
                                        <svg
                                            className="flex-1 mx-0.5 text-slate-500 dark:text-neutral-400 pointer-events-none overflow-visible"
                                            style={{ height: totalHeight }}
                                            viewBox={`0 0 40 ${totalHeight}`}
                                            preserveAspectRatio="none"
                                            aria-hidden="true"
                                        >
                                            {outputPorts.map((_, idx) => {
                                                const outY = idx * (portSize + gap) + portSize / 2;
                                                return (
                                                    <path
                                                        key={idx}
                                                        d={`M 0 ${midY} C 18 ${midY}, 22 ${outY}, 40 ${outY}`}
                                                        fill="none"
                                                        stroke="currentColor"
                                                        strokeWidth="1.25"
                                                        strokeDasharray="3 2.5"
                                                        strokeLinecap="round"
                                                        vectorEffect="non-scaling-stroke"
                                                        opacity="0.75"
                                                    />
                                                );
                                            })}
                                        </svg>
                                    )}

                                    {/* Coluna direita: Portas de saída 1..N */}
                                    <div className="flex flex-col items-center gap-1.5 shrink-0 overflow-visible">
                                        {outputPorts.map((outPort, idx) => renderPort(outPort, `splitter-out-${idx}`, 'right'))}
                                    </div>
                                </div>
                            );
                        })()
                    ) : (
                        Array.from({ length: device.ports || 1 }).map((_, i) => {
                            if (device.portConfigs?.[i] === 'duplex') {
                                const txPort = portLookup.get(`A:${i}-TX`);
                                const rxPort = portLookup.get(`A:${i}-RX`);
                                return (
                                    <div
                                        key={i}
                                        className="flex flex-col items-center gap-1 border border-slate-400/60 dark:border-neutral-600 rounded-md p-1 bg-slate-100/90 dark:bg-neutral-900/70 w-full overflow-visible"
                                    >
                                        <span className="text-[8px] font-bold text-[var(--ds-text-muted)] inline-block" style={uprightStyle}>P{i + 1}</span>
                                        <div className="flex gap-1.5 justify-center w-full overflow-visible">
                                            {renderPort(txPort, `tx-${i}`)}
                                            {renderPort(rxPort, `rx-${i}`)}
                                        </div>
                                    </div>
                                );
                            }
                            return renderPort(portLookup.get(`A:${i}`), `p-${i}`);
                        })
                    )}
                </div>
            )}
            </div>
        </div>
    );
});

DeviceCard.displayName = 'DeviceCard';

// ============================================================================
// CARD DE CABO (FAIXA SUPERIOR COLORIDA + CABEÇALHO NEUTRO DO DESIGN SYSTEM)
// ============================================================================
export const CableCard = memo(({
    cable,
    isSource,
    ports,
    position,
    rotation = 0,
    isCollapsed,
    isDragging,
    dragSourceKey,
    spotlightKeys,
    connectionByPortKey,
    signalByPortKey,
    showTags,
    onToggleCard,
    onRotateCard,
    onStartNodeDrag,
    onPortSelect,
}) => {
    const cableColor = cable.color || '#334155';
    const normRot = ((rotation % 360) + 360) % 360;
    const isSideways = normRot === 90 || normRot === 270;
    const uprightStyle = normRot ? { transform: `rotate(${-normRot}deg)` } : undefined;

    return (
        <div
            data-node-id={cable.id}
            className={cn(
                'absolute left-0 top-0 w-24 overflow-visible select-none',
                isDragging ? 'z-30' : 'z-10'
            )}
            style={{
                transform: `translate3d(${position.x}px, ${position.y}px, 0)`,
                willChange: isDragging ? 'transform' : undefined,
            }}
        >
            <div
                className={cn(
                    'w-full rounded-xl bg-slate-200 dark:bg-neutral-800 border shadow-lg overflow-visible',
                    isDragging
                        ? 'border-[var(--ds-brand-primary)] ring-2 ring-[var(--ds-brand-primary)]/50 shadow-2xl'
                        : 'border-slate-400/75 dark:border-neutral-600 hover:border-slate-500 dark:hover:border-neutral-500'
                )}
                style={normRot ? { transform: `rotate(${normRot}deg)`, transformOrigin: 'center center' } : undefined}
            >
            {/* Faixa superior indicando a cor do cabo (padrão unificado com a aba Lista) */}
            <div
                className="h-1.5 w-full rounded-t-[11px]"
                style={{ backgroundColor: cableColor }}
            />

            {/* Cabeçalho neutro arrastável */}
            <div
                className="px-2 py-2 bg-slate-300/75 dark:bg-neutral-700/80 border-b border-slate-400/50 dark:border-neutral-600 cursor-grab active:cursor-grabbing flex flex-col items-center gap-1 touch-none overflow-visible"
                style={{ borderBottomLeftRadius: isCollapsed ? 11 : 0, borderBottomRightRadius: isCollapsed ? 11 : 0 }}
                onPointerDown={(e) => onStartNodeDrag(e, cable.id, true, isSource)}
            >
                <div className="w-full flex items-center justify-between gap-1">
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onToggleCard(cable.id);
                            }}
                            className="w-5 h-5 rounded-md bg-white/75 hover:bg-white dark:bg-neutral-800 dark:hover:bg-neutral-600 text-[var(--ds-text-primary)] flex items-center justify-center shrink-0 transition-colors"
                            title={isCollapsed ? 'Expandir' : 'Recolher'}
                        >
                            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
                        </button>
                        <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                                e.stopPropagation();
                                onRotateCard && onRotateCard(cable.id, true, isSource);
                            }}
                            className="w-5 h-5 rounded-md bg-white/75 hover:bg-white dark:bg-neutral-800 dark:hover:bg-neutral-600 text-[var(--ds-text-primary)] flex items-center justify-center shrink-0 transition-colors"
                            title="Girar 90°"
                            aria-label="Girar card 90 graus"
                        >
                            <RotateCw size={11} />
                        </button>
                    </div>
                    <GripHorizontal size={12} className="text-slate-600 dark:text-neutral-300 opacity-70 shrink-0" />
                </div>

                <div
                    className={cn(
                        'w-full flex items-center justify-center overflow-visible',
                        isSideways && 'min-h-[48px]'
                    )}
                >
                    <div
                        className="flex flex-col items-center justify-center text-center"
                        style={uprightStyle}
                    >
                        <span className="text-[10px] font-extrabold break-words leading-tight text-[var(--ds-text-primary)] max-w-[84px]">
                            {cable.name}
                        </span>
                        <span className="text-[7px] font-mono font-bold px-1 py-0.5 rounded bg-white/75 dark:bg-neutral-800 text-[var(--ds-text-primary)] border border-slate-400/50 dark:border-neutral-600 leading-none mt-0.5">
                            Lado {isSource ? 'A' : 'B'}
                        </span>
                    </div>
                </div>
            </div>

            {!isCollapsed && (
                <div className="p-2 flex flex-col items-center gap-1.5 overflow-visible">
                    {ports.map((p, i) => {
                        const key = getPortKey(p.item.id, p.portIndex, p.side);
                        return (
                            <PortCircle
                                key={i}
                                portInfo={p}
                                isConnected={connectionByPortKey.has(key)}
                                isDragSource={dragSourceKey === key}
                                isSpotlight={Boolean(spotlightKeys && spotlightKeys.has(key))}
                                signalText={signalByPortKey.get(key) || ''}
                                showTags={showTags}
                                cardRotation={normRot}
                                onPortSelect={onPortSelect}
                            />
                        );
                    })}
                </div>
            )}
            </div>
        </div>
    );
});

CableCard.displayName = 'CableCard';
