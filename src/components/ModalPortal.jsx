/*
 * Gerenciador global de camadas de modais (Modal Stack), foco, roteamento de teclado
 * e fechamento pelo botão Voltar nativo (Android/iOS Capacitor + Navegador/PWA/PC).
 *
 * Regras globais garantidas em toda a aplicação:
 * 1. Qualquer modal aberto (mesmo de dentro de um drawer com CSS transform, de itens
 *    internos como fibras/splitters/OLTs/switches ou de outro modal) é renderizado via
 *    Portal em `document.body` com z-index crescente (1000, 1010, 1020...), garantindo
 *    que o modal mais recente fique SEMPRE em primeiro plano (desktop e smartphone).
 * 2. Ao abrir, o foco do teclado é trazido para dentro do modal em primeiro plano
 *    (preservando `autoFocus` interno) e restaurado ao fechar.
 * 3. Atalhos de teclado (Escape, Enter, Espaço e customizados) são roteados
 *    EXCLUSIVAMENTE para o modal que está no topo da pilha (primeiro plano).
 * 4. Botão Voltar nativo (gesto/botão físico no Android/Capacitor e botão Voltar do
 *    navegador no PC/PWA) fecha sempre o modal ou drawer mais recente em ordem LIFO.
 */

import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Capacitor } from '@capacitor/core';
import { App as CapacitorApp } from '@capacitor/app';

const BASE_MODAL_Z_INDEX = 1000;
const Z_INDEX_STEP = 10;

let nextModalId = 1;
const modalStack = [];      // Apenas modais bloqueantes (ModalPortal) -> z-index + teclado
const backStack = [];       // Todos os modais E drawers -> botão Voltar nativo (LIFO)

let keyListenerAttached = false;
let backListenersAttached = false;
let ignoredPopstateCount = 0;

const stopKeyEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
    }
};

// ============================================================================
// TECLADO GLOBAL (ROTEAMENTO PARA O MODAL EM PRIMEIRO PLANO)
// ============================================================================

const handleGlobalKeyDown = (e) => {
    if (modalStack.length === 0) return;

    const top = modalStack[modalStack.length - 1];
    if (!top) return;

    // 1. Handler customizado do modal em primeiro plano
    if (top.onKeyDownRef?.current) {
        top.onKeyDownRef.current(e);
        if (e.defaultPrevented) return;
    }

    // 2. ESC fecha apenas o modal em primeiro plano
    if (e.key === 'Escape' && top.onCloseRef?.current) {
        stopKeyEvent(e);
        top.onCloseRef.current();
        return;
    }

    // 3. ENTER confirma apenas o modal em primeiro plano (exceto em textarea/button/link)
    if (e.key === 'Enter' && top.onConfirmRef?.current) {
        const tag = e.target?.tagName;
        if (tag !== 'TEXTAREA' && tag !== 'BUTTON' && tag !== 'A') {
            stopKeyEvent(e);
            top.onConfirmRef.current();
            return;
        }
    }

    // 4. Impede que teclas (Enter/Espaço/atalhos) vazem para elementos focados atrás do modal
    const container = top.containerRef?.current;
    if (container && e.target instanceof Node && !container.contains(e.target)) {
        if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') {
            stopKeyEvent(e);
            container.focus({ preventScroll: true });
        }
    }
};

const ensureKeyListener = () => {
    if (keyListenerAttached || typeof window === 'undefined') return;
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = true;
};

const releaseKeyListenerIfEmpty = () => {
    if (!keyListenerAttached || modalStack.length > 0 || typeof window === 'undefined') return;
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    keyListenerAttached = false;
};

// ============================================================================
// BOTÃO VOLTAR NATIVO (ANDROID CAPACITOR + NAVEGADOR WEB / PWA / PC)
// ============================================================================

const handlePopState = () => {
    if (ignoredPopstateCount > 0) {
        ignoredPopstateCount--;
        return;
    }

    if (backStack.length === 0) return;

    const top = backStack.pop();
    if (top) {
        top.closedByPopstate = true;
        if (top.onCloseRef?.current) {
            top.onCloseRef.current();
        }
    }
};

const ensureBackListeners = () => {
    if (backListenersAttached || typeof window === 'undefined') return;
    backListenersAttached = true;

    if (Capacitor.isNativePlatform()) {
        // Android / iOS nativo via Capacitor: intercepta o botão/gesto Voltar do sistema
        CapacitorApp.addListener('backButton', ({ canGoBack }) => {
            if (backStack.length > 0) {
                const top = backStack.pop();
                if (top) {
                    top.closedByNativeBack = true;
                    if (top.onCloseRef?.current) {
                        top.onCloseRef.current();
                    }
                }
                return;
            }

            if (canGoBack) {
                window.history.back();
            } else {
                CapacitorApp.exitApp();
            }
        });
    } else {
        // Navegador Web / PC / PWA: intercepta o botão Voltar do navegador/smartphone
        window.addEventListener('popstate', handlePopState);
    }
};

const pushBackEntry = (id, onCloseRef) => {
    ensureBackListeners();

    const entry = {
        id,
        onCloseRef,
        hasHistoryEntry: false,
        closedByPopstate: false,
        closedByNativeBack: false,
    };

    backStack.push(entry);

    if (!Capacitor.isNativePlatform() && typeof window !== 'undefined' && window.history?.pushState) {
        try {
            window.history.pushState(
                { ...(window.history.state || {}), __ftthModalId: id },
                '',
                window.location.href
            );
            entry.hasHistoryEntry = true;
        } catch {
            // Ignora ambientes sem suporte a pushState
        }
    }

    return entry;
};

const removeBackEntry = (entry) => {
    if (!entry) return;

    const idx = backStack.indexOf(entry);
    if (idx !== -1) {
        backStack.splice(idx, 1);
    }

    // Se o modal foi fechado pelo botão X/Cancelar/Esc (e não pelo Voltar do navegador),
    // limpa a entrada sentinela do histórico sem navegar para fora da página
    if (
        !Capacitor.isNativePlatform() &&
        entry.hasHistoryEntry &&
        !entry.closedByPopstate &&
        typeof window !== 'undefined' &&
        window.history?.state?.__ftthModalId === entry.id
    ) {
        ignoredPopstateCount++;
        window.history.back();
    }
};

// ============================================================================
// EXPORTS PÚBLICOS
// ============================================================================

export const hasOpenModals = () => modalStack.length > 0;

export const isTopModal = (id) =>
    modalStack.length > 0 && modalStack[modalStack.length - 1].id === id;

/**
 * Hook leve para registrar drawers ou painéis não-bloqueantes (ex.: ProjectManagerModal,
 * Drawer lateral direito, TagsFilterPanel) na pilha do botão Voltar nativo (LIFO).
 */
export const useBackHandler = (isOpen, onClose) => {
    const idRef = useRef(null);
    if (idRef.current === null) {
        idRef.current = nextModalId++;
    }

    const onCloseRef = useRef(onClose);
    onCloseRef.current = onClose;

    useEffect(() => {
        if (!isOpen || !onCloseRef.current) return;
        const entry = pushBackEntry(idRef.current, onCloseRef);
        return () => removeBackEntry(entry);
    }, [isOpen]);
};

/**
 * Hook para registrar um modal na pilha global de camadas, foco, teclado e botão Voltar.
 */
export const useModalLayer = ({
    isOpen = true,
    onClose,
    onConfirm,
    onKeyDown,
    containerRef,
} = {}) => {
    const idRef = useRef(null);
    if (idRef.current === null) {
        idRef.current = nextModalId++;
    }

    const onCloseRef = useRef(onClose);
    const onConfirmRef = useRef(onConfirm);
    const onKeyDownRef = useRef(onKeyDown);

    onCloseRef.current = onClose;
    onConfirmRef.current = onConfirm;
    onKeyDownRef.current = onKeyDown;

    const [zIndex, setZIndex] = useState(BASE_MODAL_Z_INDEX);

    useEffect(() => {
        if (!isOpen) return;

        const id = idRef.current;
        const previousActiveElement =
            typeof document !== 'undefined' ? document.activeElement : null;

        const topZ =
            modalStack.length > 0
                ? modalStack[modalStack.length - 1].zIndex + Z_INDEX_STEP
                : BASE_MODAL_Z_INDEX;

        const entry = {
            id,
            zIndex: topZ,
            onCloseRef,
            onConfirmRef,
            onKeyDownRef,
            containerRef,
        };

        modalStack.push(entry);
        setZIndex(topZ);
        ensureKeyListener();

        // Também registra na pilha do botão Voltar nativo se tiver callback de fechamento
        const backEntry = onCloseRef.current ? pushBackEntry(id, onCloseRef) : null;

        // Traz o foco para o modal em primeiro plano sem roubar o foco de inputs com autoFocus
        const rafId = requestAnimationFrame(() => {
            const container = containerRef?.current;
            if (!container) return;
            if (!container.contains(document.activeElement)) {
                container.focus({ preventScroll: true });
            }
        });

        return () => {
            cancelAnimationFrame(rafId);
            const idx = modalStack.findIndex((item) => item.id === id);
            if (idx !== -1) {
                modalStack.splice(idx, 1);
            }
            releaseKeyListenerIfEmpty();

            if (backEntry) {
                removeBackEntry(backEntry);
            }

            // Restaura o foco anterior se o elemento ainda existir na tela
            if (
                previousActiveElement &&
                typeof previousActiveElement.focus === 'function' &&
                document.contains(previousActiveElement)
            ) {
                try {
                    previousActiveElement.focus({ preventScroll: true });
                } catch {
                    // Ignora elementos não focáveis
                }
            }
        };
    }, [isOpen, containerRef]);

    return {
        modalId: idRef.current,
        zIndex,
    };
};

/**
 * Renderiza o modal via Portal diretamente no `document.body`,
 * escapando de qualquer `transform` / `overflow-hidden` de drawers ou painéis
 * e garantindo que o modal fique sempre no topo da pilha de z-index, foco, teclado e Voltar nativo.
 */
export const ModalPortal = ({
    isOpen = true,
    onClose,
    onConfirm,
    onKeyDown,
    children,
}) => {
    const containerRef = useRef(null);
    const { modalId, zIndex } = useModalLayer({
        isOpen,
        onClose,
        onConfirm,
        onKeyDown,
        containerRef,
    });

    if (!isOpen || typeof document === 'undefined') return null;

    return ReactDOM.createPortal(
        <div
            ref={containerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal="true"
            data-modal-layer={modalId}
            className="fixed inset-0 outline-none pointer-events-none [&>*]:pointer-events-auto"
            style={{ zIndex }}
        >
            {children}
        </div>,
        document.body
    );
};

/**
 * Sub-drawer lateral direito (de cima a baixo) com animação suave de ENTRADA
 * (direita -> esquerda) e SAÍDA (esquerda -> direita), integrado ao ModalPortal
 * (z-index dinâmico, foco, Esc e botão Voltar nativo).
 */
export const RightSubDrawer = ({
    isOpen = false,
    onClose,
    onConfirm,
    onKeyDown,
    showBackdrop = false,
    panelClassName = '',
    children,
}) => {
    const containerRef = useRef(null);
    const [shouldRender, setShouldRender] = useState(isOpen);
    const [isVisible, setIsVisible] = useState(false);

    const { modalId, zIndex } = useModalLayer({
        isOpen,
        onClose,
        onConfirm,
        onKeyDown,
        containerRef,
    });

    useEffect(() => {
        if (isOpen) {
            setShouldRender(true);
            let raf2;
            const raf1 = requestAnimationFrame(() => {
                raf2 = requestAnimationFrame(() => {
                    setIsVisible(true);
                });
            });
            return () => {
                cancelAnimationFrame(raf1);
                if (raf2) cancelAnimationFrame(raf2);
            };
        }

        setIsVisible(false);
        const timer = setTimeout(() => {
            setShouldRender(false);
        }, 300);
        return () => clearTimeout(timer);
    }, [isOpen]);

    if (!shouldRender || typeof document === 'undefined') return null;

    return ReactDOM.createPortal(
        <div
            ref={containerRef}
            tabIndex={-1}
            role="dialog"
            aria-modal={showBackdrop ? 'true' : 'false'}
            data-modal-layer={modalId}
            className={`fixed inset-0 outline-none ${showBackdrop ? '' : 'pointer-events-none'}`}
            style={{ zIndex }}
        >
            {/* Backdrop com fade-in / fade-out (sem blur) */}
            {showBackdrop && (
                <div
                    onClick={() => onClose && onClose()}
                    className={`fixed inset-0 bg-[var(--ds-surface-overlay)] transition-opacity duration-300 ease-in-out ${
                        isVisible ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
                    }`}
                />
            )}

            {/* Painel lateral direito com slide-in / slide-out */}
            <div
                className={`fixed inset-y-0 right-0 h-full w-full md:w-[24rem] bg-[var(--ds-surface-page)] md:border-l border-[var(--ds-border-default)] shadow-2xl flex flex-col overflow-hidden transition-transform duration-300 ease-in-out transform ${
                    isVisible ? 'translate-x-0 pointer-events-auto' : 'translate-x-full pointer-events-none'
                } ${panelClassName}`}
            >
                {children}
            </div>
        </div>,
        document.body
    );
};

export default ModalPortal;
