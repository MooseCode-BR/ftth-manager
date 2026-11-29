/*
 * Gerenciador global de camadas de modais (Modal Stack), foco e roteamento de teclado.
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
 * 4. `hasOpenModals()` permite que atalhos do mapa e drawers de fundo ignorem teclas
 *    enquanto houver qualquer modal em primeiro plano.
 */

import React, { useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';

const BASE_MODAL_Z_INDEX = 1000;
const Z_INDEX_STEP = 10;

let nextModalId = 1;
const modalStack = [];
let globalListenerAttached = false;

const stopKeyEvent = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (typeof e.stopImmediatePropagation === 'function') {
        e.stopImmediatePropagation();
    }
};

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

const ensureGlobalListener = () => {
    if (globalListenerAttached || typeof window === 'undefined') return;
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    globalListenerAttached = true;
};

const releaseGlobalListenerIfEmpty = () => {
    if (!globalListenerAttached || modalStack.length > 0 || typeof window === 'undefined') return;
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    globalListenerAttached = false;
};

export const hasOpenModals = () => modalStack.length > 0;

export const isTopModal = (id) =>
    modalStack.length > 0 && modalStack[modalStack.length - 1].id === id;

/**
 * Hook para registrar um modal na pilha global de camadas, foco e teclado.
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
        ensureGlobalListener();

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
            releaseGlobalListenerIfEmpty();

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
 * e garantindo que o modal fique sempre no topo da pilha de z-index, foco e teclado.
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

export default ModalPortal;
