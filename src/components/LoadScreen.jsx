/*
 * Componente responsável por exibir a tela de carregamento do sistema.
 * Suporta etapas dinâmicas, barra de progresso suave e indicação do projeto sendo carregado.
 */

import React from 'react';
import LoadingFiber from './loadingfiber';
import { DS, cn } from '../theme/designSystem';

export const LoadScreen = ({
    stage = 'Carregando Sistema',
    progress = 0,
    projectName = '',
}) => {
    const clampedProgress = Math.max(5, Math.min(100, progress || 0));

    return (
        <div
            className={cn(
                DS.surface.page,
                'flex flex-col items-center justify-center h-[100dvh] w-screen select-none p-6'
            )}
        >
            <div className="flex flex-col items-center max-w-sm w-full text-center">
                {/* Animação de Fibra (fundo transparente) */}
                <div className="mb-5 flex items-center justify-center">
                    <LoadingFiber size={92} />
                </div>

                {/* Identidade da Marca */}
                <h1 className={cn(DS.text.brandTitle, 'text-2xl sm:text-3xl')}>
                    FTTH Manager
                </h1>
                <span className={cn(DS.text.brandSubtitle, 'text-[10px] mt-1 mb-4')}>
                    Cloud
                </span>

                {/* Subtítulo ou Nome do Projeto */}
                <p className={cn(DS.text.muted, 'min-h-[1.5rem] flex items-center justify-center px-4')}>
                    {projectName ? (
                        <span className="truncate max-w-[280px]">
                            Carregando projeto{' '}
                            <strong className="text-[var(--ds-text-primary)] font-bold">
                                &ldquo;{projectName}&rdquo;
                            </strong>
                        </span>
                    ) : (
                        stage
                    )}
                </p>

                {/* Barra de Progresso padronizada com cor da marca */}
                <div className="w-64 h-2 bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] rounded-full overflow-hidden mt-4">
                    <div
                        className="h-full bg-[var(--ds-brand-primary)] rounded-full transition-all duration-300 ease-out"
                        style={{ width: `${clampedProgress}%` }}
                    />
                </div>

                {/* Indicador de Etapa e Porcentagem */}
                <div className="flex items-center justify-between w-64 mt-2.5 text-[11px] font-mono">
                    <span className="truncate max-w-[195px] text-left text-[var(--ds-text-muted)]">
                        {stage}
                    </span>
                    <span className="font-bold text-[var(--ds-text-accent)]">
                        {Math.round(clampedProgress)}%
                    </span>
                </div>
            </div>
        </div>
    );
};
