/*
 * Componente responsável por exibir as imagens da galeria em tela cheia.
 * Suporta gesto de deslizar (swipe), teclado, botões de baixar/excluir/fechar
 * no topo direito e contador centralizado no topo.
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { X, ChevronLeft, ChevronRight, Download, Trash2, User, Loader2 } from 'lucide-react';
import LoadingFiber from './loadingfiber';
import useUserInfo from '../hooks/useUserInfo';
import ModalPortal from './ModalPortal';
import { ICON_SIZES } from '../theme/designSystem';
import { downloadPhoto } from '../utils/fileDownloader';

// Sub-componente para info do uploader na tela cheia
const PhotoInfoBar = ({ photo }) => {
    const { userInfo } = useUserInfo(photo?.uploadedBy);

    const formatDate = (dateStr) => {
        if (!dateStr) return '';
        try {
            const d = new Date(dateStr);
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

    const uploaderName = userInfo?.displayName || userInfo?.email || '';

    if (!photo) return null;

    return (
        <div className="absolute bottom-5 left-5 right-5 flex items-center justify-center sm:justify-start gap-3 text-white/80 text-xs pointer-events-none">
            {photo.uploadedBy && userInfo && (
                <span className="flex items-center gap-1.5">
                    {userInfo.photoURL && userInfo.photoURL.trim() ? (
                        <img
                            src={userInfo.photoURL}
                            alt=""
                            className="w-5 h-5 rounded-full object-cover border border-white/30"
                            referrerPolicy="no-referrer"
                        />
                    ) : (
                        <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center border border-white/30">
                            <User size={12} />
                        </div>
                    )}
                    <span>
                        Enviado por <strong>{uploaderName}</strong>
                    </span>
                </span>
            )}
            {photo.date && <span className="opacity-70">{formatDate(photo.date)}</span>}
        </div>
    );
};

const ImageViewer = ({ photos, initialIndex = 0, itemName = 'foto', onDelete, onClose }) => {
    const [currentIndex, setCurrentIndex] = useState(initialIndex);
    const [isLoading, setIsLoading] = useState(true);
    const [isDownloading, setIsDownloading] = useState(false);

    // Estados de gesto de deslizar (swipe) e direção da transição
    const [dragOffset, setDragOffset] = useState(0);
    const [isDragging, setIsDragging] = useState(false);
    const [slideDirection, setSlideDirection] = useState(null); // 'left' | 'right' | null
    const touchStartRef = useRef({ x: 0, y: 0, active: false, lockedAxis: null });
    const didSwipeRef = useRef(false);
    const mountTime = useRef(Date.now());

    // Fecha ou ajusta índice caso uma foto seja excluída durante a visualização
    useEffect(() => {
        if (!photos || photos.length === 0) {
            onClose && onClose();
            return;
        }
        if (currentIndex >= photos.length) {
            setCurrentIndex(photos.length - 1);
            setIsLoading(true);
        }
    }, [photos, currentIndex, onClose]);

    const safeIndex = photos && photos.length > 0 ? Math.min(currentIndex, photos.length - 1) : 0;
    const currentPhoto = photos && photos.length > 0 ? photos[safeIndex] : null;

    const triggerSlide = useCallback((dir, nextIdx) => {
        setSlideDirection(dir);
        setIsLoading(true);
        setCurrentIndex(nextIdx);
    }, []);

    const handleNext = useCallback(() => {
        if (!photos || photos.length <= 1) return;
        triggerSlide('left', (safeIndex + 1) % photos.length);
    }, [photos, safeIndex, triggerSlide]);

    const handlePrev = useCallback(() => {
        if (!photos || photos.length <= 1) return;
        triggerSlide('right', (safeIndex - 1 + photos.length) % photos.length);
    }, [photos, safeIndex, triggerSlide]);

    // Limpa classe de direção após a entrada suave
    useEffect(() => {
        if (!slideDirection) return;
        const timer = setTimeout(() => setSlideDirection(null), 260);
        return () => clearTimeout(timer);
    }, [slideDirection, safeIndex]);

    // Roteamento de teclado via ModalPortal (só dispara quando o ImageViewer está no topo da pilha)
    const handlePortalKeyDown = useCallback(
        (e) => {
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleNext();
            } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handlePrev();
            }
        },
        [handleNext, handlePrev]
    );

    // --- GESTOS DE DESLIZAR (TOUCH) ---
    const handleTouchStart = (e) => {
        if (!photos || photos.length <= 1 || e.touches.length !== 1) return;
        const touch = e.touches[0];
        touchStartRef.current = { x: touch.clientX, y: touch.clientY, active: true, lockedAxis: null };
        didSwipeRef.current = false;
        setIsDragging(true);
    };

    const handleTouchMove = (e) => {
        if (!touchStartRef.current.active || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - touchStartRef.current.x;
        const dy = touch.clientY - touchStartRef.current.y;

        if (!touchStartRef.current.lockedAxis) {
            if (Math.abs(dx) > 8 || Math.abs(dy) > 8) {
                touchStartRef.current.lockedAxis = Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y';
            }
        }

        if (touchStartRef.current.lockedAxis === 'x') {
            setDragOffset(dx);
            if (Math.abs(dx) > 12) didSwipeRef.current = true;
        }
    };

    const handleTouchEnd = () => {
        if (!touchStartRef.current.active) return;
        const finalOffset = dragOffset;
        touchStartRef.current.active = false;
        setIsDragging(false);
        setDragOffset(0);

        const SWIPE_THRESHOLD = 55;
        if (finalOffset <= -SWIPE_THRESHOLD) {
            handleNext();
        } else if (finalOffset >= SWIPE_THRESHOLD) {
            handlePrev();
        }
    };

    // --- DOWNLOAD DA IMAGEM ATUAL ---
    const handleDownloadCurrent = async (e) => {
        e.stopPropagation();
        if (!currentPhoto || isDownloading) return;

        setIsDownloading(true);
        try {
            await downloadPhoto(currentPhoto, `${itemName || 'foto'}_${safeIndex + 1}`);
        } finally {
            setIsDownloading(false);
        }
    };

    const handleDeleteCurrent = (e) => {
        e.stopPropagation();
        if (currentPhoto && onDelete) {
            onDelete(currentPhoto);
        }
    };

    const handleOverlayClick = () => {
        if (Date.now() - mountTime.current < 250) return;
        if (didSwipeRef.current) {
            didSwipeRef.current = false;
            return;
        }
        onClose && onClose();
    };

    if (!currentPhoto) return null;

    const topBtnClass =
        'w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 text-white active:scale-95 flex items-center justify-center transition-all border border-white/10 disabled:opacity-50';

    const slideAnimClass =
        slideDirection === 'left'
            ? 'animate-in fade-in slide-in-from-right-12 duration-200'
            : slideDirection === 'right'
                ? 'animate-in fade-in slide-in-from-left-12 duration-200'
                : '';

    return (
        <ModalPortal isOpen={Boolean(currentPhoto)} onClose={onClose} onKeyDown={handlePortalKeyDown}>
            <div
                className="fixed inset-0 bg-black/95 flex items-center justify-center animate-in fade-in duration-200 select-none overflow-hidden"
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
            >
            {/* Contador de Fotos — centralizado no topo */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-50 h-10 px-3.5 rounded-lg bg-white/10 border border-white/10 text-white text-xs font-bold font-mono flex items-center justify-center pointer-events-none">
                {safeIndex + 1} / {photos.length}
            </div>

            {/* Ações no canto superior direito: Baixar, Excluir e Fechar (somente ícones) */}
            <div className="absolute top-4 right-4 z-50 flex items-center gap-2">
                <button
                    type="button"
                    onClick={handleDownloadCurrent}
                    disabled={isDownloading}
                    className={topBtnClass}
                    title="Baixar imagem"
                    aria-label="Baixar imagem"
                >
                    {isDownloading ? (
                        <Loader2 size={ICON_SIZES.md} className="animate-spin" />
                    ) : (
                        <Download size={ICON_SIZES.md} />
                    )}
                </button>

                {onDelete && (
                    <button
                        type="button"
                        onClick={handleDeleteCurrent}
                        className={`${topBtnClass} hover:bg-red-600/80 hover:border-red-400/50`}
                        title="Excluir imagem"
                        aria-label="Excluir imagem"
                    >
                        <Trash2 size={ICON_SIZES.md} />
                    </button>
                )}

                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        onClose && onClose();
                    }}
                    className={topBtnClass}
                    title="Fechar visualização"
                    aria-label="Fechar visualização"
                >
                    <X size={ICON_SIZES.lg} />
                </button>
            </div>

            {/* Área da Imagem Central com suporte a deslizar */}
            <div
                className="relative w-full h-full flex items-center justify-center px-4 py-16"
                onClick={handleOverlayClick}
            >
                {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                        <LoadingFiber size={150} />
                    </div>
                )}

                <div
                    key={currentPhoto.id || currentPhoto.url || safeIndex}
                    className={`w-full h-full flex items-center justify-center ${slideAnimClass}`}
                    style={{
                        transform: dragOffset ? `translateX(${dragOffset}px)` : undefined,
                        transition: isDragging ? 'none' : 'transform 220ms ease-out',
                    }}
                >
                    <img
                        src={currentPhoto.url}
                        alt="Visualização"
                        draggable={false}
                        className={`max-w-full max-h-full object-contain shadow-2xl transition-opacity duration-200 ${
                            isLoading ? 'opacity-0' : 'opacity-100'
                        }`}
                        onLoad={() => setIsLoading(false)}
                        onClick={(e) => e.stopPropagation()}
                    />
                </div>

                {/* Data / Info do Uploader */}
                <PhotoInfoBar photo={currentPhoto} />
            </div>

            {/* Seta Esquerda */}
            {photos.length > 1 && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        handlePrev();
                    }}
                    className="hidden sm:flex absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/10 items-center justify-center transition-all active:scale-95 z-40"
                    title="Imagem anterior"
                    aria-label="Imagem anterior"
                >
                    <ChevronLeft size={28} />
                </button>
            )}

            {/* Seta Direita */}
            {photos.length > 1 && (
                <button
                    type="button"
                    onClick={(e) => {
                        e.stopPropagation();
                        handleNext();
                    }}
                    className="hidden sm:flex absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 text-white border border-white/10 items-center justify-center transition-all active:scale-95 z-40"
                    title="Próxima imagem"
                    aria-label="Próxima imagem"
                >
                    <ChevronRight size={28} />
                </button>
            )}
            </div>
        </ModalPortal>
    );
};

export default ImageViewer;
