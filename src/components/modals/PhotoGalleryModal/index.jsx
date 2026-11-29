/*
 * Modal de Galeria de Fotos estilizado com o Design System centralizado.
 * Abre maximizado em tela cheia via RightSubDrawer com animação suave
 * de entrada e saída pela direita, mantendo suporte ao botão Voltar/Esc.
 */

import React, { useRef, useState, useEffect } from 'react';
import {
    Camera,
    X,
    ImageIcon,
    Trash2,
    UploadCloud,
    CheckCircle2,
    Circle,
    CheckSquare,
    Loader2,
    Download,
} from 'lucide-react';
import ImageViewer from '../../ImageViewer';
import { RightSubDrawer } from '../../ModalPortal';
import { DS, ICON_SIZES, cn } from '../../../theme/designSystem';
import { downloadPhoto } from '../../../utils/fileDownloader';

const PhotoGalleryModal = ({
    isOpen = true,
    item,
    onClose,
    onUpload,
    onDelete,
    onBatchDelete,
    uploading,
}) => {
    const snapshotRef = useRef(item || { id: '', name: '', photos: [] });
    if (isOpen && item) {
        snapshotRef.current = item;
    }
    const activeItem = snapshotRef.current || { id: '', name: '', photos: [] };
    const photos = activeItem.photos || [];

    const fileInputRef = useRef(null);
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [isSelectionMode, setIsSelectionMode] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);

    const [isViewerOpen, setIsViewerOpen] = useState(false);
    const [viewerIndex, setViewerIndex] = useState(0);

    // Limpa seleção quando o item muda ou quando o modal fecha
    useEffect(() => {
        setSelectedIds(new Set());
        setIsSelectionMode(false);
        if (!isOpen) {
            setIsViewerOpen(false);
        }
    }, [activeItem.id, isOpen]);

    // Gera thumbnail leve em WebP via Canvas
    const generateThumbnail = (file, maxWidth = 300) => {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = (event) => {
                const img = new Image();
                img.onload = () => {
                    const canvas = document.createElement('canvas');
                    const ctx = canvas.getContext('2d');

                    const ratio = maxWidth / img.width;
                    const width = maxWidth;
                    const height = img.height * ratio;

                    canvas.width = width;
                    canvas.height = height;

                    ctx.drawImage(img, 0, 0, width, height);

                    canvas.toBlob(
                        (blob) => {
                            const thumbFile = new File([blob], `thumb_${file.name}`, {
                                type: 'image/webp',
                                lastModified: Date.now(),
                            });
                            resolve(thumbFile);
                        },
                        'image/webp',
                        0.7
                    );
                };
                img.src = event.target.result;
            };
            reader.readAsDataURL(file);
        });
    };

    const handleFileChange = async (e) => {
        if (e.target.files && e.target.files.length > 0) {
            const filesArray = Array.from(e.target.files);
            const filesWithThumbnails = await Promise.all(
                filesArray.map(async (file) => {
                    const thumbnailFile = await generateThumbnail(file, 300);
                    return {
                        original: file,
                        thumbnail: thumbnailFile,
                    };
                })
            );

            onUpload && onUpload(activeItem, filesWithThumbnails);
            e.target.value = '';
        }
    };

    const toggleSelection = (photoId) => {
        const newSet = new Set(selectedIds);
        if (newSet.has(photoId)) {
            newSet.delete(photoId);
        } else {
            newSet.add(photoId);
        }
        setSelectedIds(newSet);
    };

    const handleDeleteSelected = () => {
        if (selectedIds.size === 0) return;
        const photosToDelete = photos.filter((p) => selectedIds.has(p.id));
        onBatchDelete && onBatchDelete(activeItem, photosToDelete);
        setSelectedIds(new Set());
        setIsSelectionMode(false);
    };

    const handleDownloadSelected = async () => {
        const selectedPhotos = photos.filter((p) => selectedIds.has(p.id));
        if (selectedPhotos.length === 0 || isDownloading) return;

        setIsDownloading(true);
        try {
            for (let i = 0; i < selectedPhotos.length; i++) {
                await downloadPhoto(selectedPhotos[i], `${activeItem.name || 'foto'}_${i + 1}`);
                if (i < selectedPhotos.length - 1) {
                    await new Promise((r) => setTimeout(r, 250));
                }
            }
        } finally {
            setIsDownloading(false);
        }
    };

    const toggleSelectAll = () => {
        if (selectedIds.size === photos.length) {
            setSelectedIds(new Set());
        } else {
            setSelectedIds(new Set(photos.map((p) => p.id)));
        }
    };

    const handleCancelSelection = () => {
        setSelectedIds(new Set());
        setIsSelectionMode(false);
    };

    const openViewer = (index) => {
        setViewerIndex(index);
        setIsViewerOpen(true);
    };

    const handleDrawerClose = () => {
        if (isViewerOpen) {
            setIsViewerOpen(false);
            return;
        }
        onClose && onClose();
    };

    return (
        <>
            <RightSubDrawer
                isOpen={isOpen}
                onClose={handleDrawerClose}
                showBackdrop={false}
                panelClassName="!w-full md:!w-full md:!border-l-0"
            >
                {/* Cabeçalho padronizado — apenas título, botão ativar seleção e fechar */}
                <div className="shrink-0 bg-[var(--ds-surface-card)] border-b border-[var(--ds-border-default)]">
                    <div className={DS.card.accentBar} />
                    <div className="px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 max-w-[1600px] mx-auto w-full">
                        <div className="flex items-center gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-lg bg-[var(--ds-brand-soft-bg)] border border-[var(--ds-brand-soft-border)] flex items-center justify-center text-[var(--ds-text-accent)] shrink-0">
                                <Camera size={ICON_SIZES.md} />
                            </div>
                            <div className="min-w-0">
                                <span className="block font-brand text-[10px] uppercase tracking-[0.22em] text-[var(--ds-text-accent)] leading-none mb-0.5 truncate">
                                    Galeria de Fotos
                                </span>
                                <div className="flex items-center gap-2 min-w-0">
                                    <h3
                                        className="text-base font-black tracking-tight text-[var(--ds-text-primary)] truncate"
                                        title={activeItem.name}
                                    >
                                        {activeItem.name || 'Item'}
                                    </h3>
                                    <span className="shrink-0 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] text-[var(--ds-text-secondary)]">
                                        {photos.length} {photos.length === 1 ? 'foto' : 'fotos'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            {photos.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const next = !isSelectionMode;
                                        setIsSelectionMode(next);
                                        if (!next) setSelectedIds(new Set());
                                    }}
                                    className={cn(
                                        DS.button.hoverExpandBase,
                                        isSelectionMode ? DS.button.hoverExpandActive : DS.button.hoverExpandIdle
                                    )}
                                    title={isSelectionMode ? 'Desativar modo seleção' : 'Selecionar fotos'}
                                    aria-label={isSelectionMode ? 'Desativar modo seleção' : 'Selecionar fotos'}
                                >
                                    <CheckSquare size={ICON_SIZES.sm} className="shrink-0" />
                                    <span className={DS.button.hoverExpandLabel}>Selecionar</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={onClose}
                                className={DS.button.iconSurface}
                                title="Fechar galeria"
                                aria-label="Fechar galeria"
                            >
                                <X size={ICON_SIZES.lg} />
                            </button>
                        </div>
                    </div>
                </div>

                {/* Grade de Fotos (Maximizada) */}
                <div
                    className={cn(
                        'flex-1 overflow-y-auto p-4 sm:p-6 bg-[var(--ds-surface-page)]',
                        isSelectionMode && photos.length > 0 && 'pb-24 sm:pb-28'
                    )}
                >
                    <div className="max-w-[1600px] mx-auto h-full">
                        {photos.length === 0 ? (
                            <div className="h-full min-h-[280px] flex flex-col items-center justify-center text-center p-8 rounded-2xl border border-dashed border-[var(--ds-border-default)] bg-[var(--ds-surface-card)]">
                                <div className="w-16 h-16 rounded-2xl bg-[var(--ds-surface-subtle)] border border-[var(--ds-border-default)] flex items-center justify-center text-[var(--ds-text-muted)] mb-4">
                                    <ImageIcon size={32} />
                                </div>
                                <p className="text-sm font-bold text-[var(--ds-text-primary)] mb-1">
                                    Nenhuma foto adicionada ainda
                                </p>
                                <p className="text-xs text-[var(--ds-text-muted)] max-w-xs">
                                    Use o botão abaixo para anexar registros fotográficos e evidências deste item.
                                </p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3 sm:gap-4">
                                {photos.map((photo, idx) => {
                                    const isSelected = selectedIds.has(photo.id);
                                    return (
                                        <div
                                            key={photo.id || idx}
                                            onClick={() => (isSelectionMode ? toggleSelection(photo.id) : openViewer(idx))}
                                            className={cn(
                                                'group relative aspect-square rounded-xl overflow-hidden bg-[var(--ds-surface-card)] border cursor-pointer transition-all shadow-sm',
                                                isSelected
                                                    ? 'border-[var(--ds-brand-primary)] ring-2 ring-[var(--ds-brand-primary)] scale-[0.98]'
                                                    : 'border-[var(--ds-border-default)] hover:border-[var(--ds-brand-primary)]/70 hover:shadow-md'
                                            )}
                                        >
                                            <img
                                                src={photo.thumbnailUrl || photo.url}
                                                alt="Evidência"
                                                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                                                loading="lazy"
                                                decoding="async"
                                                onError={(e) => {
                                                    e.target.onerror = null;
                                                    e.target.src = 'https://placehold.co/400?text=Imagem+Perdida';
                                                    e.target.className = 'w-full h-full object-cover opacity-50';
                                                }}
                                            />

                                            {/* Indicador de Seleção */}
                                            {isSelectionMode && (
                                                <div className="absolute top-2.5 right-2.5 z-10">
                                                    {isSelected ? (
                                                        <div className="bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] rounded-full p-0.5 shadow-md">
                                                            <CheckCircle2 size={20} />
                                                        </div>
                                                    ) : (
                                                        <Circle className="text-white drop-shadow-md bg-black/30 rounded-full" size={22} />
                                                    )}
                                                </div>
                                            )}

                                            {/* Data da foto */}
                                            {photo.date && (
                                                <div className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-mono">
                                                    {new Date(photo.date).toLocaleDateString()}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Dock flutuante de ações de seleção na base da tela (cores invertidas — amarelo primário) */}
                {isSelectionMode && photos.length > 0 && (() => {
                    const dockBtnClass =
                        'h-9 w-9 p-0 md:w-auto md:px-3.5 rounded-lg bg-black/10 hover:bg-black/20 active:scale-95 text-[var(--ds-brand-on-primary)] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-40 disabled:pointer-events-none';

                    return (
                        <div className="pointer-events-none absolute inset-x-0 bottom-4 sm:bottom-5 z-30 flex justify-center px-3">
                            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3 py-2 rounded-2xl bg-[var(--ds-brand-primary)] text-[var(--ds-brand-on-primary)] border border-black/15 shadow-2xl shadow-black/30 animate-in fade-in slide-in-from-bottom-4 duration-200">
                                <span className="h-9 px-2.5 rounded-lg bg-black/10 text-[var(--ds-brand-on-primary)] text-xs font-bold font-mono inline-flex items-center justify-center shrink-0">
                                    {selectedIds.size}/{photos.length}
                                </span>

                                <div className="w-px h-6 bg-black/15 shrink-0" />

                                <button
                                    type="button"
                                    onClick={toggleSelectAll}
                                    className={dockBtnClass}
                                    title={selectedIds.size === photos.length ? 'Desmarcar todas' : 'Selecionar todas'}
                                    aria-label={selectedIds.size === photos.length ? 'Desmarcar todas' : 'Selecionar todas'}
                                >
                                    <CheckSquare size={ICON_SIZES.sm} className="shrink-0" />
                                    <span className="hidden md:inline">
                                        {selectedIds.size === photos.length ? 'Desmarcar todas' : 'Selecionar todas'}
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleDownloadSelected}
                                    disabled={selectedIds.size === 0 || isDownloading}
                                    className={dockBtnClass}
                                    title="Baixar selecionadas"
                                    aria-label="Baixar selecionadas"
                                >
                                    {isDownloading ? (
                                        <Loader2 size={ICON_SIZES.sm} className="animate-spin shrink-0" />
                                    ) : (
                                        <Download size={ICON_SIZES.sm} className="shrink-0" />
                                    )}
                                    <span className="hidden md:inline">Baixar</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleDeleteSelected}
                                    disabled={selectedIds.size === 0}
                                    className={dockBtnClass}
                                    title="Excluir selecionadas"
                                    aria-label="Excluir selecionadas"
                                >
                                    <Trash2 size={ICON_SIZES.sm} className="shrink-0" />
                                    <span className="hidden md:inline">Excluir</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleCancelSelection}
                                    className={dockBtnClass}
                                    title="Cancelar seleção"
                                    aria-label="Cancelar seleção"
                                >
                                    <X size={ICON_SIZES.sm} className="shrink-0" />
                                    <span className="hidden md:inline">Cancelar</span>
                                </button>
                            </div>
                        </div>
                    );
                })()}

                {/* Rodapé fixo (Upload) */}
                {!isSelectionMode && (
                    <div className="shrink-0 px-4 sm:px-6 py-3 bg-[var(--ds-surface-card)] border-t border-[var(--ds-border-default)]">
                        <div className="max-w-md mx-auto">
                            <input
                                type="file"
                                accept="image/*"
                                multiple
                                ref={fileInputRef}
                                className="hidden"
                                onChange={handleFileChange}
                            />
                            <button
                                type="button"
                                onClick={() => fileInputRef.current?.click()}
                                disabled={uploading}
                                className={cn(DS.button.primary, 'w-full py-2.5 text-xs')}
                            >
                                {uploading ? (
                                    <>
                                        <Loader2 size={ICON_SIZES.sm} className="animate-spin" />
                                        <span>Enviando imagens...</span>
                                    </>
                                ) : (
                                    <>
                                        <UploadCloud size={ICON_SIZES.md} />
                                        <span>Adicionar Fotos</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                )}
            </RightSubDrawer>

            {/* Visualizador de imagem em tela cheia */}
            {isOpen && isViewerOpen && photos.length > 0 && (
                <ImageViewer
                    photos={photos}
                    initialIndex={viewerIndex}
                    itemName={activeItem.name}
                    onDelete={(photo) => onDelete && onDelete(activeItem, photo)}
                    onClose={() => setIsViewerOpen(false)}
                />
            )}
        </>
    );
};

export default PhotoGalleryModal;
