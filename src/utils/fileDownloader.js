/*
 * Utilitário para salvar arquivos de forma segura para qualquer tamanho no Android/iOS e Web.
 * Atualmente está sendo utilizado para salvar arquivos no momento em que o usuário salva um projeto FTTH.
 */

import { Capacitor, CapacitorHttp } from '@capacitor/core';
import { saveAs } from 'file-saver';
import { ref, getBlob } from 'firebase/storage';
import { storage } from '../config/firebaseConfig';

/**
 * Problema resolvido: Filesystem.writeFile do Capacitor serializa o arquivo inteiro
 * como Base64 pela ponte JS→Native. Acima de ~36 MB o heap da WebView estoura e
 * o app fecha. O capacitor-blob-writer resolve isso fazendo streaming do arquivo
 * via um servidor HTTP local, sem passar pela ponte de memória.
 *
 * @param {Blob} content  - Conteúdo do arquivo como Blob
 * @param {string} filename - Nome do arquivo com extensão
 */
export const saveFile = async (content, filename) => {
    const isNative = Capacitor.isNativePlatform();

    if (isNative) {
        try {
            const write_blob = (await import('capacitor-blob-writer')).default;
            const { Filesystem, Directory } = await import('@capacitor/filesystem');
            const { Share } = await import('@capacitor/share');
            const { Toast } = await import('@capacitor/toast');

            try { await Toast.show({ text: `Preparando: ${filename}` }); } catch (e) { }

            // Garante que o conteúdo é um Blob (caso venha como string por algum motivo)
            const blob = content instanceof Blob
                ? content
                : new Blob([content], { type: 'application/octet-stream' });

            // Escreve via streaming HTTP local — sem base64, sem overhead de memória
            await write_blob({
                path: filename,
                directory: Directory.Cache,
                blob,
                recursive: false,
                on_fallback(error) {
                    // O fallback usa appendFile em chunks — ainda seguro para arquivos grandes
                    console.warn('capacitor-blob-writer usando fallback para:', filename, error);
                }
            });

            // Pega a URI nativa do arquivo gravado para compartilhar
            const { uri } = await Filesystem.getUri({
                path: filename,
                directory: Directory.Cache
            });

            await Share.share({
                title: filename,
                url: uri,
            });

            return;

        } catch (error) {
            console.error('Erro na exportação nativa:', error);
            alert('Não foi possível compartilhar o arquivo: ' + error.message);
        }
    }

    // Fluxo Web — file-saver funciona normalmente
    saveAs(content, filename);
};

/**
 * Converte string Base64 (retornada pelo CapacitorHttp) em Blob.
 */
const base64ToBlob = (base64, mimeType = 'image/jpeg') => {
    const clean = base64.includes(',') ? base64.split(',')[1] : base64;
    const byteCharacters = atob(clean);
    const byteArrays = [];
    for (let offset = 0; offset < byteCharacters.length; offset += 8192) {
        const slice = byteCharacters.slice(offset, offset + 8192);
        const byteNumbers = new Array(slice.length);
        for (let i = 0; i < slice.length; i++) {
            byteNumbers[i] = slice.charCodeAt(i);
        }
        byteArrays.push(new Uint8Array(byteNumbers));
    }
    return new Blob(byteArrays, { type: mimeType });
};

/**
 * Baixa uma foto do Firebase Storage (ou URL) como Blob e salva diretamente
 * no dispositivo via saveFile (Web: download direto; Android/iOS: nativo).
 *
 * Ordem de tentativa para obter o Blob:
 * 1. Firebase Storage SDK `getBlob` (envia Auth + App Check automaticamente)
 * 2. CapacitorHttp (no Android/iOS nativo, ignora CORS da WebView)
 * 3. `fetch(url)` padrão
 */
export const downloadPhoto = async (photo, fileNameBase = 'foto') => {
    if (!photo) return false;
    const url = photo.url || photo.thumbnailUrl;
    const storagePath = photo.path || photo.thumbnailPath;
    if (!url && !storagePath) return false;

    const safeBase = (fileNameBase || 'foto').replace(/[^a-zA-Z0-9_-]+/g, '_');
    let blob = null;

    // 0. Em desenvolvimento (Vite dev server), usa proxy local para evitar bloqueio de CORS do bucket de teste
    if (import.meta.env.DEV && !Capacitor.isNativePlatform() && url && url.startsWith('https://firebasestorage.googleapis.com')) {
        try {
            const proxyUrl = url.replace('https://firebasestorage.googleapis.com', '/__fb_storage');
            const res = await fetch(proxyUrl);
            if (res.ok) {
                blob = await res.blob();
            }
        } catch (err) {
            console.warn('Proxy de dev para Storage falhou, tentando alternativa:', err);
        }
    }

    // 1. No nativo (Android/iOS), tenta via CapacitorHttp (sem restrição de CORS)
    if (!blob && url && Capacitor.isNativePlatform()) {
        try {
            const response = await CapacitorHttp.get({
                url,
                responseType: 'blob',
            });
            if (response?.data && typeof response.data === 'string') {
                const contentType =
                    response.headers?.['content-type'] ||
                    response.headers?.['Content-Type'] ||
                    'image/jpeg';
                blob = base64ToBlob(response.data, contentType);
            }
        } catch (err) {
            console.warn('CapacitorHttp falhou ao baixar imagem:', err);
        }
    }

    // 2. Tenta fetch direto (rápido e sem backoff longo caso CORS esteja ativo no bucket)
    if (!blob && url) {
        try {
            const res = await fetch(url);
            if (res.ok) {
                blob = await res.blob();
            }
        } catch (err) {
            console.warn('fetch direto bloqueado (provavelmente CORS no bucket):', err);
        }
    }

    // 3. Fallback via Firebase Storage SDK (envia Auth + App Check)
    if (!blob && (storagePath || (url && url.includes('firebasestorage.googleapis.com')))) {
        try {
            const fileRef = ref(storage, storagePath || url);
            blob = await getBlob(fileRef);
        } catch (err) {
            console.warn('getBlob do Firebase Storage falhou:', err);
        }
    }

    if (blob) {
        const rawExt = (blob.type && blob.type.split('/')[1]?.split(';')[0]) || 'jpg';
        const ext = rawExt === 'jpeg' ? 'jpg' : rawExt;
        await saveFile(blob, `${safeBase}.${ext}`);
        return true;
    }

    // Fallback final apenas se todos os métodos de Blob falharem
    if (url) {
        window.open(url, '_blank', 'noopener,noreferrer');
    }
    return false;
};
