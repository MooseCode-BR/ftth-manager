import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { DS, cn } from '../theme/designSystem';

const VIEWPORT_PADDING = 12;
const FLIP_GAP = 24;

// Calcula os limites úteis da tela levando em conta painéis/modais abertos e a Dock inferior
const getUsableViewportBounds = () => {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    let minX = VIEWPORT_PADDING;
    let maxX = vw - VIEWPORT_PADDING;
    let minY = VIEWPORT_PADDING;
    let maxY = vh - VIEWPORT_PADDING;

    // 1. Painéis laterais e bottom-sheet abertos (Projetos, Explorador, DetailPanel)
    const insetEls = document.querySelectorAll('[data-map-inset]');
    insetEls.forEach((el) => {
        const edge = el.getAttribute('data-map-inset');
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return;

        if (edge === 'left' && r.width < vw * 0.8 && r.right > 0) {
            minX = Math.max(minX, r.right + VIEWPORT_PADDING);
        } else if (edge === 'right' && r.width < vw * 0.8 && r.left < vw) {
            maxX = Math.min(maxX, r.left - VIEWPORT_PADDING);
        } else if (edge === 'right-or-bottom') {
            if (vw >= 768) {
                if (r.width < vw * 0.8 && r.left < vw) {
                    maxX = Math.min(maxX, r.left - VIEWPORT_PADDING);
                }
            } else if (r.height < vh * 0.85 && r.top < vh) {
                maxY = Math.min(maxY, r.top - VIEWPORT_PADDING);
            }
        }
    });

    // 2. Evita abrir escondida atrás da Dock inferior
    const dockBar = document.querySelector('.dock-wrapper [role="toolbar"]');
    if (dockBar) {
        const dr = dockBar.getBoundingClientRect();
        if (dr.width > 0 && dr.height > 0 && dr.top > vh * 0.5) {
            maxY = Math.min(maxY, dr.top - VIEWPORT_PADDING);
        }
    }

    // Garantia de sanidade caso a tela seja extremamente estreita
    if (maxX <= minX + 120) {
        minX = VIEWPORT_PADDING;
        maxX = vw - VIEWPORT_PADDING;
    }
    if (maxY <= minY + 120) {
        minY = VIEWPORT_PADDING;
        maxY = vh - VIEWPORT_PADDING;
    }

    return { minX, maxX, minY, maxY };
};

export default function DraggableToolbar({ children, className = '', containerStyle = {} }) {
    const [isDragging, setIsDragging] = useState(false);

    // Referências para alta performance (não acionam re-renderização)
    const toolbarRef = useRef(null);
    const currentOffset = useRef({ x: 0, y: 0 });
    const dragStart = useRef({ x: 0, y: 0 });
    const hasUserDraggedRef = useRef(false);

    // Reposiciona automaticamente dentro da área útil visível (invertendo de lado quando necessário)
    const clampIntoViewport = useCallback(() => {
        const el = toolbarRef.current;
        if (!el || hasUserDraggedRef.current) return;

        // Mede a posição natural (sem offset) para calcular o ajuste exato
        el.style.transform = 'translate(0px, 0px)';
        const rect = el.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;

        const { minX, maxX, minY, maxY } = getUsableViewportBounds();

        let dx = 0;
        let dy = 0;

        // Ajuste horizontal: se estourar à direita, inverte para a esquerda do clique; depois garante limites
        if (rect.right > maxX) {
            dx = -(rect.width + FLIP_GAP);
            if (rect.left + dx < minX) {
                dx = maxX - rect.right;
            }
        }
        if (rect.left + dx < minX) {
            dx = minX - rect.left;
        }
        if (rect.right + dx > maxX) {
            dx = maxX - rect.right;
        }

        // Ajuste vertical: se estourar embaixo, inverte para cima do clique; depois garante limites
        if (rect.bottom > maxY) {
            dy = -(rect.height + FLIP_GAP);
            if (rect.top + dy < minY) {
                dy = maxY - rect.bottom;
            }
        }
        if (rect.top + dy < minY) {
            dy = minY - rect.top;
        }
        if (rect.bottom + dy > maxY) {
            dy = maxY - rect.bottom;
        }

        const finalX = Math.round(dx);
        const finalY = Math.round(dy);
        currentOffset.current = { x: finalX, y: finalY };
        el.style.transform = `translate(${finalX}px, ${finalY}px)`;
    }, []);

    // Aplica imediatamente na montagem e garante após o posicionamento assíncrono do Popup do Leaflet
    useLayoutEffect(() => {
        hasUserDraggedRef.current = false;
        clampIntoViewport();
        const rafId = window.requestAnimationFrame(clampIntoViewport);
        const timerId = window.setTimeout(clampIntoViewport, 40);

        window.addEventListener('resize', clampIntoViewport);
        return () => {
            window.cancelAnimationFrame(rafId);
            window.clearTimeout(timerId);
            window.removeEventListener('resize', clampIntoViewport);
        };
    }, [clampIntoViewport]);

    const handleMouseDown = (e) => {
        if (e.target.closest('button')) return;

        e.stopPropagation();
        hasUserDraggedRef.current = true;
        setIsDragging(true);
        dragStart.current = {
            x: e.clientX - currentOffset.current.x,
            y: e.clientY - currentOffset.current.y,
        };
    };

    const handleTouchStart = (e) => {
        if (e.target.closest('button')) return;

        e.stopPropagation();
        hasUserDraggedRef.current = true;
        setIsDragging(true);
        dragStart.current = {
            x: e.touches[0].clientX - currentOffset.current.x,
            y: e.touches[0].clientY - currentOffset.current.y,
        };
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!isDragging || !toolbarRef.current) return;
            e.stopPropagation();

            currentOffset.current = {
                x: e.clientX - dragStart.current.x,
                y: e.clientY - dragStart.current.y,
            };

            toolbarRef.current.style.transform = `translate(${currentOffset.current.x}px, ${currentOffset.current.y}px)`;
        };

        const handleTouchMove = (e) => {
            if (!isDragging || !toolbarRef.current) return;
            e.preventDefault(); // Previne que a tela role no mobile enquanto arrasta

            currentOffset.current = {
                x: e.touches[0].clientX - dragStart.current.x,
                y: e.touches[0].clientY - dragStart.current.y,
            };

            toolbarRef.current.style.transform = `translate(${currentOffset.current.x}px, ${currentOffset.current.y}px)`;
        };

        const handleMouseUp = (e) => {
            if (isDragging) {
                if (e) e.stopPropagation();
                setIsDragging(false);
            }
        };

        if (isDragging) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
            window.addEventListener('touchmove', handleTouchMove, { passive: false });
            window.addEventListener('touchend', handleMouseUp);
        }

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
            window.removeEventListener('touchmove', handleTouchMove);
            window.removeEventListener('touchend', handleMouseUp);
        };
    }, [isDragging]);

    return (
        /* CAMADA EXTERNA: Responsável pela física. Movimenta sem NENHUMA transição/atraso */
        <div
            ref={toolbarRef}
            className={cn('absolute z-[9999] touch-none', className)}
            style={{
                transform: `translate(${currentOffset.current.x}px, ${currentOffset.current.y}px)`,
                ...containerStyle,
            }}
            onMouseDown={handleMouseDown}
            onTouchStart={handleTouchStart}
            onClick={(e) => e.stopPropagation()}
        >
            {/* CAMADA INTERNA: Estética padronizada via Design System (Light & Dark) */}
            <div
                className={cn(
                    'min-w-[140px] rounded-2xl border backdrop-blur-xl overflow-hidden text-[var(--ds-text-primary)] transition-all duration-200',
                    isDragging
                        ? 'cursor-grabbing scale-[1.03] shadow-[0_20px_50px_rgba(0,0,0,0.35)] bg-[var(--ds-surface-card)] border-[var(--ds-brand-primary)] ring-1 ring-[var(--ds-brand-primary)]/40'
                        : 'cursor-grab shadow-2xl bg-[var(--ds-surface-glass)] border-[var(--ds-border-default)]'
                )}
            >
                <div className={DS.card.accentBar} />
                <div className="p-2 flex flex-col items-center">
                    {children}
                </div>
            </div>
        </div>
    );
}
