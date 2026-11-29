/*
 * Barra de ferramentas flutuante da Bancada de Conexões.
 * Estilizada com os tokens do Design System (Light & Dark).
 */

import React, { memo } from 'react';
import { ZoomIn, ZoomOut, ScanLine, Tag, Magnet, Maximize2, Minimize2, Sun, Moon } from 'lucide-react';
import { DS, cn } from '../../../theme/designSystem';

const WorkbenchToolbar = memo(({
    zoomLabelRef,
    showTags,
    snapToGrid,
    isFullscreen,
    isDarkMode,
    onZoomIn,
    onZoomOut,
    onFitAll,
    onToggleTags,
    onToggleSnap,
    onToggleTheme,
    onToggleFullscreen,
}) => {
    const baseBtn =
        'w-8 h-8 rounded-lg flex items-center justify-center transition-all active:scale-95 border';
    const idleBtn =
        'bg-[var(--ds-surface-subtle)] border-transparent text-[var(--ds-text-secondary)] hover:bg-[var(--ds-surface-subtle-hover)] hover:text-[var(--ds-text-primary)]';
    const activeBtn =
        'bg-[var(--ds-brand-soft-bg)] border-[var(--ds-brand-primary)] text-[var(--ds-text-accent)] shadow-sm';

    return (
        <div
            className="absolute top-3 right-3 z-40 flex flex-col gap-1 bg-[var(--ds-surface-card)] border border-[var(--ds-border-default)] p-1.5 rounded-xl shadow-xl"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={(e) => e.stopPropagation()}
        >
            <button
                type="button"
                onClick={onZoomIn}
                className={cn(baseBtn, idleBtn)}
                title="Aproximar (Zoom +)"
                aria-label="Aproximar"
            >
                <ZoomIn size={15} />
            </button>

            <span
                ref={zoomLabelRef}
                className="text-[9px] font-mono font-bold text-[var(--ds-text-muted)] text-center leading-none py-0.5 select-none"
                title="Nível de zoom atual"
            >
                100%
            </span>

            <button
                type="button"
                onClick={onZoomOut}
                className={cn(baseBtn, idleBtn)}
                title="Afastar (Zoom -)"
                aria-label="Afastar"
            >
                <ZoomOut size={15} />
            </button>

            <div className="h-px bg-[var(--ds-border-default)] my-0.5" />

            <button
                type="button"
                onClick={onFitAll}
                className={cn(baseBtn, idleBtn)}
                title="Centralizar e ajustar conteúdo na tela"
                aria-label="Ajustar conteúdo na tela"
            >
                <ScanLine size={15} />
            </button>

            <button
                type="button"
                onClick={onToggleTags}
                className={cn(baseBtn, showTags ? activeBtn : idleBtn)}
                title={showTags ? 'Ocultar etiquetas de sinal' : 'Mostrar etiquetas de sinal'}
                aria-label="Alternar etiquetas de sinal"
            >
                <Tag size={15} />
            </button>

            <button
                type="button"
                onClick={onToggleSnap}
                className={cn(baseBtn, snapToGrid ? activeBtn : idleBtn)}
                title={snapToGrid ? 'Alinhamento à grade ativo (clique para desativar)' : 'Ativar alinhamento à grade'}
                aria-label="Alternar alinhamento à grade"
            >
                <Magnet size={15} />
            </button>

            <div className="h-px bg-[var(--ds-border-default)] my-0.5" />

            <button
                type="button"
                onClick={onToggleTheme}
                className={cn(baseBtn, idleBtn, 'hover:text-[var(--ds-text-accent)]')}
                title={isDarkMode ? 'Mudar para Modo Claro' : 'Mudar para Modo Escuro'}
                aria-label="Alternar tema claro e escuro"
            >
                <span className={DS.motion.themeIconWrapper}>
                    <Sun
                        size={15}
                        className={isDarkMode ? DS.motion.themeSunActive : DS.motion.themeSunHidden}
                    />
                    <Moon
                        size={15}
                        className={!isDarkMode ? DS.motion.themeMoonActive : DS.motion.themeMoonHidden}
                    />
                </span>
            </button>

            <button
                type="button"
                onClick={onToggleFullscreen}
                className={cn(baseBtn, isFullscreen ? activeBtn : idleBtn)}
                title={isFullscreen ? 'Sair de tela cheia' : 'Tela cheia'}
                aria-label={isFullscreen ? 'Sair de tela cheia' : 'Tela cheia'}
            >
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
        </div>
    );
});

WorkbenchToolbar.displayName = 'WorkbenchToolbar';

export default WorkbenchToolbar;
