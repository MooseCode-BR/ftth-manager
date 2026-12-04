import { ATTENUATION } from '../config/constants';
import { saveFile } from './fileDownloader';
//import tokml from 'tokml';


// Busca conexões de cabos em nós ====================//
export const findConnection = (connections, itemId, portId, side = 'A') => {
    return connections.find(
        c => (c.fromId === itemId && c.fromPort === portId && c.fromSide === side) || (c.toId === itemId && c.toPort === portId && c.toSide === side));
};
//===================================================//



// Trata as Informações de Sinal (Nome do sinal) ===//
export const getSignalInfo = (items, connections, portLabels, signalConfigs, itemId, portId, side = 'A', visited = new Set()) => {
    const key = `${itemId}-${portId}-${side}`;
    // Evita loops infinitos (ex: A liga em B, B liga em A)
    if (visited.has(key)) return [];
    visited.add(key);

    const item = items.find(i => i.id === itemId);
    if (!item) return [];

    const uniqueKey = `${itemId}-${portId}`;
    const config = signalConfigs[uniqueKey];

    // 1. Recupera sinais criados manualmente nesta porta (Local)
    let localSignals = [];
    let allowedIds = null;

    if (config) {
        if (typeof config === 'string') {
            localSignals = [{ id: 'legacy-' + uniqueKey, name: config, isLit: false }];
        }
        else {
            const localIsLit = config.isLit === true;
            localSignals = (config.local || []).map(s => ({ ...s, isLit: localIsLit }));
            allowedIds = config.allowed || null;
        }
    }

    // 2. Identifica de onde vêm os sinais (Fontes / Upstream)
    let sources = [];

    if (item.type === 'DIO') {
        if (side === 'BACK') {
            // O lado de trás apenas reflete o da frente (passagem direta interna)
            return getSignalInfo(items, connections, portLabels, signalConfigs, itemId, portId, 'FRONT', visited);
        } else {
            // Lado da FRENTE: Recebe sinal da conexão frontal E da conexão traseira (passagem)
            const frontConn = findConnection(connections, itemId, portId, 'FRONT');
            if (frontConn) sources.push(frontConn);

            const backConn = findConnection(connections, itemId, portId, 'BACK');
            if (backConn) sources.push(backConn);
        }
    }
    else if (item.type === 'POE') {
        if (side === 'LAN') {
            // Lado LAN reflete o lado POE (passagem interna)
            return getSignalInfo(items, connections, portLabels, signalConfigs, itemId, portId, 'POE', visited);
        } else {
            // Lado POE: Recebe sinal de ambas as conexões (POE e LAN)
            const poeConn = findConnection(connections, itemId, portId, 'POE');
            if (poeConn) sources.push(poeConn);

            const lanConn = findConnection(connections, itemId, portId, 'LAN');
            if (lanConn) sources.push(lanConn);
        }
    }
    else if (item.type === 'SPLITTER') {
        if (portId !== 0 && portId !== '0') {
            // Saídas (1-8): recebem sinal da entrada (porta 0)
            const inputConn = findConnection(connections, itemId, 0, 'A');
            if (inputConn) sources.push(inputConn);
        }
        else {
            // Entrada (0): recebe sinal da conexão externa nela mesma
            const c = findConnection(connections, itemId, portId, 'A');
            if (c) sources.push(c);
        }
    }
    else if (item.type === 'CABLE') {
        // Cabo é bidirecional.
        // O sinal nesta fibra é a soma do que entra por ESTE lado + o que vem do OUTRO lado.

        // Fonte 1: Conexão direta neste lado (ex: OLT ligada aqui)
        const c1 = findConnection(connections, itemId, portId, side);
        if (c1) sources.push(c1);

        // Fonte 2: Conexão do outro lado (passando por dentro da fibra)
        const otherSide = side === 'A' ? 'B' : 'A';
        const c2 = findConnection(connections, itemId, portId, otherSide);
        if (c2) sources.push(c2);
    }
    else {
        // Outros equipamentos (OLT, Switch, Cliente): sinal vem da conexão direta na porta
        const c = findConnection(connections, itemId, portId, side);
        if (c) sources.push(c);
    }

    // 3. Processa recursivamente todas as fontes encontradas
    let upstreamSignals = [];
    sources.forEach(conn => {
        const isT = conn.toId === itemId;
        // Pega recursivamente os sinais do item vizinho
        const s = getSignalInfo(items, connections, portLabels, signalConfigs, isT ? conn.fromId : conn.toId, isT ? conn.fromPort : conn.toPort, isT ? conn.fromSide : conn.toSide, visited);
        upstreamSignals = [...upstreamSignals, ...s];
    });

    // 4. Limpeza e Retorno
    // Remove duplicatas (agora essencial, pois podemos pegar o mesmo sinal por caminhos diferentes)
    const uniqueSignals = Array.from(new Map(upstreamSignals.map(s => [s.id, s])).values());

    // Aplica filtros de permissão (allowedIds) se houver
    const filtered = allowedIds ? uniqueSignals.filter(s => allowedIds.includes(s.id)) : uniqueSignals;

    // Junta com os sinais locais
    const result = [...filtered, ...localSignals];

    // Remove duplicatas finais (sinais locais sempre têm prioridade sobre ecos de upstream; preserva isLit = true)
    const finalMap = new Map();
    filtered.forEach(s => {
        const existing = finalMap.get(s.id);
        if (!existing || (s.isLit && !existing.isLit)) {
            finalMap.set(s.id, existing ? { ...existing, isLit: true } : s);
        }
    });
    localSignals.forEach(s => {
        const existing = finalMap.get(s.id);
        finalMap.set(s.id, {
            ...s,
            isLit: Boolean(s.isLit || existing?.isLit),
        });
    });
    return Array.from(finalMap.values());
};

// Retorna true se houver pelo menos um sinal com luz (fibra acesa)
export const isFiberLit = (signals) => Array.isArray(signals) && signals.some(s => s?.isLit === true);
//==================================================//



// Cálculo de potencia ============================//
export const calculatePower = (items, connections, itemId, portId, side = 'A', visited = new Set()) => {
    const key = `${itemId}-${portId}-${side}`;
    if (visited.has(key)) return null; // Evita loop infinito
    visited.add(key);

    const item = items.find(i => i.id === itemId);
    if (!item) return null;

    // 1. BASE: Se for OLT (Porta PON), retorna a potência inicial
    if (item.type === 'OLT') {
        // Assume que portas PON (não uplinks) emitem sinal
        if (String(portId).includes('-p-')) return ATTENUATION.DEFAULT_TX;
        return null; // Uplinks não emitem sinal PON downstream
    }

    // 2. BUSCA UPSTREAM (De onde vem o sinal?)
    let prevPower = null;
    let connectionLoss = 0;
    let componentLoss = 0;

    // Lógica para Splitter (Entrada -> Saída)
    if (item.type === 'SPLITTER') {
        if (portId === 0 || portId === '0') {
            // Se estou na entrada do splitter, busco o cabo conectado aqui
            const conn = findConnection(connections, itemId, 0, 'A');
            if (conn) {
                const isT = conn.toId === itemId;
                prevPower = calculatePower(items, connections, isT ? conn.fromId : conn.toId, isT ? conn.fromPort : conn.toPort, isT ? conn.fromSide : conn.toSide, visited);
                connectionLoss = conn.type === 'FUSION' ? ATTENUATION.FUSION_LOSS : ATTENUATION.CONNECTOR_LOSS;
            }
        }
        else {
            // Se estou na saída, o sinal vem da porta de entrada (0)
            // Recursividade interna: pega a potência da porta 0 e subtrai a perda do splitter
            prevPower = calculatePower(items, connections, itemId, 0, 'A', visited);
            // Calcula perda baseada no número de portas (ratio)
            // Se ports = 9 (1 entrada + 8 saídas), ratio é 8.
            const ratio = item.ports - 1;
            componentLoss = ATTENUATION.SPLITTER_LOSS[ratio] || 10.5; // Default para 1:8 se não achar
        }
    }
    // Lógica para Cabos e Passivos (Passagem direta)
    else {
        let upstreamConn = null;

        if (item.type === 'CABLE') {
            // Cabo passa o sinal do lado A para B (ou vice-versa)
            const otherSide = side === 'A' ? 'B' : 'A';
            upstreamConn = findConnection(connections, itemId, portId, otherSide);
        }
        else if (item.type === 'DIO' || item.type === 'CEO' || item.type === 'CTO') {
            // Passivos comuns: buscam conexão na mesma porta (ou frente/trás no DIO)
            if (side === 'FRONT') upstreamConn = findConnection(connections, itemId, portId, 'FRONT'); // DIO Front
            else if (side === 'BACK') return calculatePower(items, connections, itemId, portId, 'FRONT', visited); // DIO Back pede pro Front
            else upstreamConn = findConnection(connections, itemId, portId, side);
        }
        else if (item.type === 'POE') {
            // POE Patch Panel: LAN reflete POE (passagem interna)
            if (side === 'POE') upstreamConn = findConnection(connections, itemId, portId, 'POE');
            else if (side === 'LAN') return calculatePower(items, connections, itemId, portId, 'POE', visited);
        }

        if (upstreamConn) {
            const isT = upstreamConn.toId === itemId;
            prevPower = calculatePower(items, connections, isT ? upstreamConn.fromId : upstreamConn.toId, isT ? upstreamConn.fromPort : upstreamConn.toPort, isT ? upstreamConn.fromSide : upstreamConn.toSide, visited);
            connectionLoss = upstreamConn.type === 'FUSION' ? ATTENUATION.FUSION_LOSS : ATTENUATION.CONNECTOR_LOSS;
        }
    }

    // 3. CÁLCULO FINAL
    if (prevPower !== null) {
        return prevPower - connectionLoss - componentLoss;
    }

    return null;
};
//=================================================//



// Decodifica entidades XML e HTML (&lt;, &gt;, &amp;, &quot;, &apos;, &#39;, etc.)
// Usado na importação de KML e para prevenir duplicação de escape
export const unescapeXML = (str) => {
    if (typeof str !== 'string') return str;
    return str
        .replace(/&amp;lt;/g, '<')
        .replace(/&amp;gt;/g, '>')
        .replace(/&amp;quot;/g, '"')
        .replace(/&amp;apos;/g, "'")
        .replace(/&amp;amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&#39;/g, "'")
        .replace(/&#34;/g, '"')
        .replace(/&#60;/g, '<')
        .replace(/&#62;/g, '>')
        .replace(/&#38;/g, '&')
        .replace(/&amp;/g, '&');
};

// Escapa caracteres especiais XML apenas para elementos de texto simples fora de CDATA (ex: <name>)
// Primeiro decodifica entidades para evitar double-escaping (ex: &amp;lt; ou &lt;&gt;)
export const escapeXML = (str) => {
    if (typeof str !== 'string') return str;
    const cleanStr = unescapeXML(str);
    return cleanStr.replace(/[<>&'"]/g, (c) => {
        switch (c) {
            case '<': return '&lt;';
            case '>': return '&gt;';
            case '&': return '&amp;';
            case '\'': return '&apos;';
            case '"': return '&quot;';
            default: return c;
        }
    });
};

// Envolve o texto em CDATA de forma segura para KML (<description>)
// No CDATA do XML, caracteres como <, >, &, ", ' NÃO devem ser escapados para entidades,
// permitindo que símbolos como '<>', '->' e anotações ricas apareçam exatamente como pretendido.
// Apenas a sequência de fechamento de CDATA ']]>' é tratada para não quebrar a sintaxe XML.
export const wrapCDATA = (text) => {
    if (!text || !String(text).trim()) return '<![CDATA[]]>';
    const cleanText = unescapeXML(String(text).trim());
    const safeContent = cleanText.replace(/\]\]>/g, ']]]]><![CDATA[>');
    return `<![CDATA[${safeContent}]]>`;
};


// EXPORTAÇÃO KML =================================//
// 1. Função auxiliar para converter cor HEX (#RRGGBB) para KML (aabbggrr)
const hexToKmlColor = (hex) => {
    if (!hex) return 'ff000000'; // Preto padrão
    const cleanHex = hex.replace('#', '');

    // Se for curto (ex: #fff), expande
    const fullHex = cleanHex.length === 3
        ? cleanHex.split('').map(c => c + c).join('')
        : cleanHex;

    // Separa R, G, B
    const r = fullHex.substring(0, 2);
    const g = fullHex.substring(2, 4);
    const b = fullHex.substring(4, 6);

    // Retorna Alpha(ff) + Blue + Green + Red (Formato KML)
    return `ff${b}${g}${r}`;
};
// 1. Gera o mapa de sinais do Cabo (Fibra a Fibra)
const generateCableDescription = (cable, allItems, connections, signalConfigs, portLabels = {}) => {
    let text = `=== MAPA DE SINAIS ===\n\n`;

    for (let i = 0; i < cable.ports; i++) {
        // Pega o sinal (Lado A é suficiente para verificar o que passa na fibra)
        const signals = getSignalInfo(allItems, connections, portLabels, signalConfigs, cable.id, i, 'A');
        const signalText = signals.length > 0
            ? signals.map(s => s.name).join(', ')
            : 'Livre';

        text += `[FO ${i + 1}]: ${signalText}\n`;
    }

    if (cable.notes) {
        text += `\n=== ANOTAÇÕES ===\n`;
        text += `${cable.notes}\n`;
    }

    return wrapCDATA(text);
};
// 2. Gera o Plano de Fusão do Nó (O que conecta com o que)
const generateNodeDescription = (node, allItems, connections, signalConfigs, portLabels = {}) => {
    // Encontra todos os cabos conectados a este nó (externamente)
    const attachedCables = allItems.filter(i =>
        i.type === 'CABLE' && (i.fromNode === node.id || i.toNode === node.id)
    );

    let text = ``;

    // Se não tiver cabos, retorna descrição básica
    if (attachedCables.length === 0) {
        text += `Tipo: ${node.type}\nSem cabos conectados.\n\n`;
    } else {
        text += `=== PLANO DE FUSÃO ===\n\n`;

        // Para cada cabo conectado a esta caixa...
        attachedCables.forEach(cable => {
            // Descobre qual lado do cabo entra nesta caixa (A ou B)
            const mySide = cable.fromNode === node.id ? 'A' : 'B';

            text += `--- Cabo: ${cable.name || 'Sem nome'} (Lado ${mySide}) ---\n`;

            for (let i = 0; i < cable.ports; i++) {
                // Busca o que está conectado nesta fibra, deste lado (mySide)
                const conn = findConnection(connections, cable.id, i, mySide);

                // Busca o sinal que passa aqui através de toda a topologia
                const signals = getSignalInfo(allItems, connections, portLabels, signalConfigs, cable.id, i, mySide);
                const signalText = signals.length > 0
                    ? signals.map(s => s.name).join(', ')
                    : '-';

                let destText = 'Livre';

                if (conn) {
                    // Identifica o destino
                    const targetId = conn.toId === cable.id ? conn.fromId : conn.toId;
                    let targetItem = allItems.find(x => x.id === targetId);
                    const targetPort = conn.toId === cable.id ? conn.fromPort : conn.toPort;

                    if (targetItem) {
                        let targetName = targetItem.name || 'Sem nome';
                        let targetDetail = '';

                        if (targetItem.type === 'CABLE') {
                            targetDetail = `(Fibra ${parseInt(targetPort) + 1})`;
                            destText = `${targetName} ${targetDetail}`;
                        }
                        else if (targetItem.type === 'SPLITTER') {
                            targetDetail = (targetPort === 0 || targetPort === '0') ? '(IN)' : `(OUT ${targetPort})`;
                            destText = `Splitter: ${targetName} ${targetDetail}`;
                        }
                        else if (targetItem.type === 'DIO' || targetItem.type === 'OLT') {
                            destText = `${targetItem.type}: ${targetName} (Porta ${parseInt(targetPort) + 1})`;
                        }
                        else {
                            destText = `${targetName}`;
                        }
                    }
                }

                text += `[FO ${i + 1}] -> ${destText} | Sinal: ${signalText}\n`;
            }
            text += `\n`;
        });
    }

    if (node.notes) {
        text += `=== ANOTAÇÕES ===\n`;
        text += `${node.notes}\n`;
    }

    return wrapCDATA(text);
};
// 2. Retorna o ícone KML específico com base no tipo e iconType
const getNodeKmlIcon = (node) => {
    switch (node.type) {
        case 'POP': return 'http://maps.google.com/mapfiles/kml/shapes/target.png';
        case 'CEO': return 'http://maps.google.com/mapfiles/kml/shapes/triangle.png';
        case 'CTO': return 'http://maps.google.com/mapfiles/kml/shapes/donut.png';
        case 'TOWER': return 'http://maps.google.com/mapfiles/kml/paddle/wht-diamond.png';
        case 'POST': return 'http://maps.google.com/mapfiles/kml/shapes/placemark_square.png';
        case 'OBJECT':
            switch (node.iconType) {
                case 'MapPin': return 'http://maps.google.com/mapfiles/kml/pushpin/wht-pushpin.png';
                case 'Home': return 'http://maps.google.com/mapfiles/kml/shapes/homegardenbusiness.png';
                case 'Shell': return 'http://maps.google.com/mapfiles/kml/shapes/square.png';
                case 'Diamond': return 'http://maps.google.com/mapfiles/kml/shapes/open-diamond.png';
                default: return 'http://maps.google.com/mapfiles/kml/pushpin/wht-pushpin.png';
            }
        default: return 'http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png';
    }
};

// 3. Função Principal de Download
export const downloadKML = async (selectedProjects, data, signalConfigs, options = {}) => {
    if (!selectedProjects || selectedProjects.length === 0) return 0;

    const { items = [], connections = [], allProjects = [], portLabels = {} } = data || {};
    const { allowedItemIds = null, fileSuffix = '' } = options || {};
    const allowedSet = allowedItemIds
        ? (allowedItemIds instanceof Set ? allowedItemIds : new Set(allowedItemIds))
        : null;
    const isAllowed = (item) => !allowedSet || allowedSet.has(item.id);

    // Imports feitos uma vez fora do loop
    const { getDocs, getDoc, query, collection, doc } = await import('firebase/firestore');
    const { db } = await import('../config/firebaseConfig');

    // Base acumulada com todos os itens, conexões, configurações de sinal e labels
    const allItems = [...items];
    const allConnections = [...connections];
    const allSignalConfigs = { ...(signalConfigs || {}) };
    const allPortLabels = { ...(portLabels || {}) };

    // 1. Garante que os dados dos projetos selecionados estejam presentes
    for (const project of selectedProjects) {
        const projectPath = `artifacts/ftth-production/users/${project.ownerId}/projects/${project.id}`;
        const hasProjectItems = allItems.some(i => i._projectId === project.id);

        if (!hasProjectItems) {
            try {
                const itemsSnap = await getDocs(query(collection(db, `${projectPath}/items`)));
                const fetchedItems = itemsSnap.docs.map(d => ({ id: d.id, ...d.data(), _projectId: project.id, _ownerId: project.ownerId }));
                allItems.push(...fetchedItems);

                const connSnap = await getDocs(query(collection(db, `${projectPath}/connections`)));
                const fetchedConns = connSnap.docs.map(d => ({ id: d.id, ...d.data(), _projectId: project.id, _ownerId: project.ownerId }));
                allConnections.push(...fetchedConns);
            } catch (e) {
                console.warn(`Erro ao buscar dados do projeto ${project.name}:`, e);
            }
        }

        // Mescla as configurações de sinais do projeto sem sobrescrever as dos outros projetos
        try {
            const signalsDoc = await getDoc(doc(db, `${projectPath}/settings`, 'signals'));
            if (signalsDoc.exists()) {
                const { id, _migrated, _projectId, ...sigData } = signalsDoc.data();
                Object.assign(allSignalConfigs, sigData);
            }
        } catch (_) { }
    }

    // 2. Carregamento resiliente de nós/projetos conectados que estejam faltando em allItems
    const missingNodeIds = new Set();
    allItems.forEach(i => {
        if (i.type === 'CABLE') {
            if (i.fromNode && !allItems.some(n => n.id === i.fromNode)) missingNodeIds.add(i.fromNode);
            if (i.toNode && !allItems.some(n => n.id === i.toNode)) missingNodeIds.add(i.toNode);
        }
    });

    if (missingNodeIds.size > 0 && allProjects && allProjects.length > 0) {
        for (const otherProj of allProjects) {
            if (allItems.some(i => i._projectId === otherProj.id)) continue;

            try {
                const otherPath = `artifacts/ftth-production/users/${otherProj.ownerId}/projects/${otherProj.id}`;
                const otherSnap = await getDocs(query(collection(db, `${otherPath}/items`)));
                const otherItems = otherSnap.docs.map(d => ({ id: d.id, ...d.data(), _projectId: otherProj.id, _ownerId: otherProj.ownerId }));

                if (otherItems.some(oi => missingNodeIds.has(oi.id))) {
                    allItems.push(...otherItems);

                    const otherConnSnap = await getDocs(query(collection(db, `${otherPath}/connections`)));
                    allConnections.push(...otherConnSnap.docs.map(d => ({ id: d.id, ...d.data(), _projectId: otherProj.id, _ownerId: otherProj.ownerId })));

                    const otherSigDoc = await getDoc(doc(db, `${otherPath}/settings`, 'signals'));
                    if (otherSigDoc.exists()) {
                        const { id, _migrated, _projectId, ...sigData } = otherSigDoc.data();
                        Object.assign(allSignalConfigs, sigData);
                    }
                }
            } catch (_) { }
        }
    }

    // 3. Monta e exporta o KML de cada projeto selecionado
    let exportedCount = 0;
    for (const project of selectedProjects) {
        try {
            // Separa elementos deste projeto (respeitando allowedSet quando exportação for filtrada)
            const areas = allItems.filter(i => i._projectId === project.id && i.type === 'AREA' && isAllowed(i));
            const nodes = allItems.filter(i => i._projectId === project.id && !i.parentId && i.type !== 'CABLE' && i.type !== 'AREA' && isAllowed(i));

            // REGRA DE PERTENCIMENTO DE CABOS:
            // O cabo pertence ao projeto cujo o node onde o lado de origem (fromNode) do cabo está conectado.
            // Cabos conectando nodes de dois projetos diferentes pertencem ao projeto do nó de origem.
            const cables = allItems.filter(item => {
                if (item.type !== 'CABLE' || !isAllowed(item)) return false;

                const originNode = allItems.find(n => n.id === item.fromNode);
                if (originNode) {
                    return originNode._projectId === project.id;
                }

                // Fallback caso o nó de origem não seja encontrado
                return item._projectId === project.id;
            });

            // Evita gerar arquivo KML vazio quando filtrado
            if (allowedSet && areas.length === 0 && nodes.length === 0 && cables.length === 0) {
                continue;
            }

            // Monta o KML do projeto
            let kmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
    <Document>
        <name>${escapeXML(project.name)}</name>
        <description>Exportado do FTTH Manager Cloud</description>`;

            // --- PONTOS (Caixas / Clientes) ---
            nodes.forEach(node => {
                if (node.lat && node.lng) {
                    const color = hexToKmlColor(node.color || '#ffffff');
                    const description = generateNodeDescription(node, allItems, allConnections, allSignalConfigs, allPortLabels);
                    const iconUrl = getNodeKmlIcon(node);
                    kmlContent += `
        <Placemark>
            <name>${escapeXML(node.name || '')}</name>
            <description>${description}</description>
            <Style>
                <IconStyle>
                    <color>${color}</color>
                    <scale>1.1</scale>
                    <Icon>
                        <href>${iconUrl}</href>
                    </Icon>
                </IconStyle>
                <LabelStyle>
                    <scale>0.8</scale>
                </LabelStyle>
            </Style>
            <Point>
                <coordinates>${node.lng},${node.lat},0</coordinates>
            </Point>
        </Placemark>`;
                }
            });

            // --- ÁREAS (Polígonos) ---
            areas.forEach(area => {
                if (area.positions && area.positions.length >= 3) {
                    const strokeColor = hexToKmlColor(area.color || '#3b82f6');
                    const fillColor = hexToKmlColor(area.fillColor || '#3b82f6');

                    const opacityHex = Math.round((area.fillOpacity || 40) * 2.55).toString(16).padStart(2, '0');
                    const strokeOpacityHex = Math.round((area.colorOpacity != null ? area.colorOpacity : 100) * 2.55).toString(16).padStart(2, '0');
                    const kmlFillColor = opacityHex + fillColor.substring(2);
                    const kmlStrokeColor = strokeOpacityHex + strokeColor.substring(2);

                    let coordsString = '';
                    area.positions.forEach(p => {
                        const lat = Array.isArray(p) ? p[0] : p.lat;
                        const lng = Array.isArray(p) ? p[1] : p.lng;
                        coordsString += `${lng},${lat},0 `;
                    });
                    const firstLat = Array.isArray(area.positions[0]) ? area.positions[0][0] : area.positions[0].lat;
                    const firstLng = Array.isArray(area.positions[0]) ? area.positions[0][1] : area.positions[0].lng;
                    coordsString += `${firstLng},${firstLat},0`;

                    kmlContent += `
        <Placemark>
            <name>${escapeXML(area.name || 'Área')}</name>
            <description>${wrapCDATA(area.notes || '')}</description>
            <Style>
                <LineStyle>
                    <color>${kmlStrokeColor}</color>
                    <width>2</width>
                </LineStyle>
                <PolyStyle>
                    <color>${kmlFillColor}</color>
                    <fill>1</fill>
                    <outline>1</outline>
                </PolyStyle>
            </Style>
            <Polygon>
                <tessellate>1</tessellate>
                <outerBoundaryIs>
                    <LinearRing>
                        <coordinates>${coordsString}</coordinates>
                    </LinearRing>
                </outerBoundaryIs>
            </Polygon>
        </Placemark>`;
                }
            });

            // --- LINHAS (Cabos) ---
            cables.forEach(cable => {
                const nodeA = allItems.find(n => n.id === cable.fromNode);
                const nodeB = allItems.find(n => n.id === cable.toNode);

                const latA = nodeA?.lat ?? cable.startCoords?.lat;
                const lngA = nodeA?.lng ?? cable.startCoords?.lng;
                const latB = nodeB?.lat ?? cable.endCoords?.lat;
                const lngB = nodeB?.lng ?? cable.endCoords?.lng;

                if (latA != null && lngA != null && latB != null && lngB != null) {
                    const strokeColor = hexToKmlColor(cable.color || '#000000');
                    const description = generateCableDescription(cable, allItems, allConnections, allSignalConfigs, allPortLabels);

                    let coordsString = `${lngA},${latA},0`;
                    if (cable.waypoints && cable.waypoints.length > 0) {
                        cable.waypoints.forEach(wp => { coordsString += ` ${wp.lng},${wp.lat},0`; });
                    }
                    coordsString += ` ${lngB},${latB},0`;

                    kmlContent += `
        <Placemark>
            <name>${escapeXML(cable.name || 'Cabo')}</name>
            <description>${description}</description>
            <Style>
                <LineStyle>
                    <color>${strokeColor}</color>
                    <width>5</width>
                </LineStyle>
            </Style>
            <LineString>
                <tessellate>1</tessellate>
                <coordinates>${coordsString}</coordinates>
            </LineString>
        </Placemark>`;
                }
            });

            kmlContent += `
    </Document>
</kml>`;

            // Dispara o download individual ou compartilha nativamente
            const blob = new Blob([kmlContent], { type: 'application/vnd.google-earth.kml+xml' });
            const safeName = project.name.replace(/[^a-z0-9à-ú ]/gi, '_');

            await saveFile(blob, `${safeName}${fileSuffix}.kml`);
            exportedCount++;

        } catch (error) {
            console.error(`Erro ao gerar KML do projeto ${project.name}:`, error);
        }
    }

    return exportedCount;
};
//=================================================//


// IMPORTAÇÃO KML =================================//
// Converte cor KML (aabbggrr) para Hex Web (#rrggbb) em minúsculas
const kmlColorToHex = (kmlColor) => {
    if (!kmlColor) return '#000000';
    let c = kmlColor.trim().replace(/^#/, '');

    if (c.length === 8) {
        const blue = c.substring(2, 4);
        const green = c.substring(4, 6);
        const red = c.substring(6, 8);
        return `#${red}${green}${blue}`.toLowerCase();
    } else if (c.length === 6) {
        const blue = c.substring(0, 2);
        const green = c.substring(2, 4);
        const red = c.substring(4, 6);
        return `#${red}${green}${blue}`.toLowerCase();
    }
    return '#000000';
};
const kmlColorToHexAndOpacity = (kmlColor) => {
    if (!kmlColor) return { hex: '#000000', opacity: 100 };
    let c = kmlColor.trim().replace(/^#/, '');
    if (c.length === 8) {
        const alphaHex = c.substring(0, 2);
        const blue = c.substring(2, 4);
        const green = c.substring(4, 6);
        const red = c.substring(6, 8);
        return {
            hex: `#${red}${green}${blue}`.toLowerCase(),
            opacity: Math.round(parseInt(alphaHex, 16) / 2.55) || 100
        };
    } else if (c.length === 6) {
        const blue = c.substring(0, 2);
        const green = c.substring(2, 4);
        const red = c.substring(4, 6);
        return { hex: `#${red}${green}${blue}`.toLowerCase(), opacity: 100 };
    }
    return { hex: '#000000', opacity: 100 };
};

// Fallback inteligente: infere cor a partir de ícones do Google Earth (query ?color=RRGGBB ou nome do pino)
const inferColorFromIconHref = (href) => {
    if (!href) return null;
    // Google Earth Web usa URLs como .../icon?color=ffffff&id=2000
    const queryMatch = href.match(/[?&]color=([0-9a-fA-F]{6})\b/);
    if (queryMatch) {
        return `#${queryMatch[1].toLowerCase()}`;
    }
    const lower = href.toLowerCase();
    if (lower.includes('wht-') || lower.includes('white')) return '#ffffff';
    if (lower.includes('ylw-') || lower.includes('yellow')) return '#eab308';
    if (lower.includes('red-')) return '#ef4444';
    if (lower.includes('grn-') || lower.includes('green')) return '#22c55e';
    if (lower.includes('ltblu-') || lower.includes('cyan') || lower.includes('aqua')) return '#06b6d4';
    if (lower.includes('blu-') || lower.includes('blue')) return '#3b82f6';
    if (lower.includes('purple')) return '#a855f7';
    if (lower.includes('pink')) return '#ec4899';
    if (lower.includes('orange')) return '#f97316';
    return null;
};
// 1. Função que tenta adivinhar o tipo do item pelo nome
const guessTypeByName = (name) => {
    const n = name.toUpperCase();
    if (n.includes('CTO') || n.includes('ATENDIMENTO')) return 'CTO';
    if (n.includes('CEO') || n.includes('EMENDA')) return 'CEO';
    if (n.includes('POP') || n.includes('OLT') || n.includes('DATA CENTER')) return 'POP';
    if (n.includes('CLIENTE') || n.includes('CASA')) return 'CLIENT';
    if (n.includes('TORRE') || n.includes('BASE')) return 'TOWER';
    if (n.includes('POSTE') || n.includes('POSTEAMENTO')) return 'POST';
    return 'OBJECT';
};
// 2. Função principal de processamento do texto KML
export const parseKMLImport = (kmlText) => {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(kmlText, "text/xml");

    // Helpers resilientes a namespaces (kml:Style, gx:CascadingStyle, kml:id, etc.)
    const getElementsByLocal = (parent, localName) => {
        if (!parent) return [];
        const byNS = parent.getElementsByTagNameNS ? parent.getElementsByTagNameNS('*', localName) : [];
        if (byNS && byNS.length > 0) return Array.from(byNS);
        const byTag = parent.getElementsByTagName ? parent.getElementsByTagName(localName) : [];
        return byTag ? Array.from(byTag) : [];
    };

    const getFirstByLocal = (parent, localName) => {
        const list = getElementsByLocal(parent, localName);
        return list.length > 0 ? list[0] : null;
    };

    const getElementId = (el) => {
        if (!el || !el.getAttribute) return null;
        return (
            el.getAttribute('id') ||
            el.getAttribute('kml:id') ||
            (el.getAttributeNS ? el.getAttributeNS('*', 'id') : null) ||
            null
        );
    };

    const normalizeStyleRef = (url) => {
        if (!url) return null;
        const trimmed = url.trim();
        if (!trimmed) return null;
        if (trimmed.includes('#')) {
            return `#${trimmed.split('#').pop().trim()}`;
        }
        return `#${trimmed}`;
    };

    const extractStyleColors = (styleEl) => {
        if (!styleEl) return {};
        const lineStyle = getFirstByLocal(styleEl, 'LineStyle');
        const lineColorRaw = getFirstByLocal(lineStyle, 'color')?.textContent?.trim() || null;

        const iconStyle = getFirstByLocal(styleEl, 'IconStyle');
        const iconColorRaw = getFirstByLocal(iconStyle, 'color')?.textContent?.trim() || null;
        const iconHref = getFirstByLocal(iconStyle, 'href')?.textContent?.trim() || null;

        const polyStyle = getFirstByLocal(styleEl, 'PolyStyle');
        const polyColorRaw = getFirstByLocal(polyStyle, 'color')?.textContent?.trim() || null;

        const iconHex = iconColorRaw
            ? kmlColorToHex(iconColorRaw)
            : inferColorFromIconHref(iconHref);
        const lineHex = lineColorRaw ? kmlColorToHex(lineColorRaw) : null;

        return {
            iconHex,
            lineHex,
            lineColorRaw,
            polyColorRaw,
        };
    };

    const iconStyleMap = {};
    const lineHexMap = {};
    const polyStyleMap = {};
    const lineStyleMap = {};

    const registerStyle = (id, colors) => {
        if (!id || !colors) return;
        const key = normalizeStyleRef(id);
        if (!key) return;
        if (colors.iconHex) iconStyleMap[key] = colors.iconHex;
        if (colors.lineHex) lineHexMap[key] = colors.lineHex;
        if (colors.lineColorRaw) lineStyleMap[key] = colors.lineColorRaw;
        if (colors.polyColorRaw) polyStyleMap[key] = colors.polyColorRaw;
    };

    // 1. MAPEAMENTO DE ESTILOS (<Style> e <gx:CascadingStyle kml:id="...">)
    const styles = getElementsByLocal(xmlDoc, 'Style');
    styles.forEach((style) => {
        let id = getElementId(style);
        // Google Earth Web envolve <Style> dentro de <gx:CascadingStyle kml:id="...">
        if (!id && style.parentNode) {
            const parentLocal = (style.parentNode.localName || style.parentNode.nodeName || '').replace(/^.*:/, '');
            if (parentLocal === 'CascadingStyle') {
                id = getElementId(style.parentNode);
            }
        }
        if (id) {
            registerStyle(id, extractStyleColors(style));
        }
    });

    // 1b. MAPEAMENTO DE <StyleMap> (suporta referências encadeadas e <Style> inline dentro de <Pair>)
    const styleMaps = getElementsByLocal(xmlDoc, 'StyleMap');
    const pendingStyleMapLinks = [];

    styleMaps.forEach((sm) => {
        const id = getElementId(sm);
        if (!id) return;

        const pairs = getElementsByLocal(sm, 'Pair');
        let chosenPair = null;
        for (let j = 0; j < pairs.length; j++) {
            const key = getFirstByLocal(pairs[j], 'key')?.textContent?.trim();
            if (key === 'normal') {
                chosenPair = pairs[j];
                break;
            }
        }
        if (!chosenPair && pairs.length > 0) {
            chosenPair = pairs[0];
        }
        if (!chosenPair) return;

        const inlinePairStyle = getFirstByLocal(chosenPair, 'Style');
        if (inlinePairStyle) {
            registerStyle(id, extractStyleColors(inlinePairStyle));
        }

        const rawUrl = getFirstByLocal(chosenPair, 'styleUrl')?.textContent?.trim();
        const targetKey = normalizeStyleRef(rawUrl);
        if (targetKey) {
            pendingStyleMapLinks.push({ idKey: normalizeStyleRef(id), targetKey });
        }
    });

    // Resolve referências StyleMap -> Style / StyleMap -> StyleMap (até 3 passagens)
    for (let pass = 0; pass < 3; pass++) {
        pendingStyleMapLinks.forEach(({ idKey, targetKey }) => {
            if (!iconStyleMap[idKey] && iconStyleMap[targetKey]) iconStyleMap[idKey] = iconStyleMap[targetKey];
            if (!lineHexMap[idKey] && lineHexMap[targetKey]) lineHexMap[idKey] = lineHexMap[targetKey];
            if (!polyStyleMap[idKey] && polyStyleMap[targetKey]) polyStyleMap[idKey] = polyStyleMap[targetKey];
            if (!lineStyleMap[idKey] && lineStyleMap[targetKey]) lineStyleMap[idKey] = lineStyleMap[targetKey];
        });
    }

    // 2. TRAVESSIA RECURSIVA OTIMIZADA (Sem lógica de pastas)
    const rawPoints = [];
    const rawLines = [];
    const rawAreas = [];

    const getTextByTagName = (parent, tagName) => {
        const first = getFirstByLocal(parent, tagName);
        if (first) return first.textContent || '';
        const children = parent.children || [];
        for (let i = 0; i < children.length; i++) {
            const childName = (children[i].localName || children[i].nodeName || '').replace(/^.*:/, '').toLowerCase();
            if (childName === tagName.toLowerCase()) return children[i].textContent || '';
        }
        return "";
    };

    // O processPlacemark agora recebe as pastas (tags) onde ele se encontra
    const processPlacemark = (p, currentTags) => {
        const rawName = getTextByTagName(p, "name").trim() || "";
        const rawDescription = getTextByTagName(p, "description").trim() || "";

        const name = unescapeXML(rawName);
        const description = unescapeXML(
            rawDescription
                .replace(/<br\s*[\/]?>/gi, '\n')
                .replace(/<\/p>/gi, '\n')
                .replace(/<\/div>/gi, '\n')
                .replace(/<\/?(b|i|u|strong|em|span|font|table|tr|td|th|tbody|thead)\b[^>]*>/gi, '')
        ).trim();

        const styleUrl = normalizeStyleRef(getTextByTagName(p, "styleUrl"));
        // Nunca mistura LineStyle em nós nem IconStyle em cabos:
        // na especificação KML 2.2, <color> omitido em IconStyle ou LineStyle significa branco (#ffffff)
        let nodeColor = (styleUrl && iconStyleMap[styleUrl]) || null;
        let cableColor = (styleUrl && lineHexMap[styleUrl]) || null;

        const inlineStyle = getFirstByLocal(p, "Style");
        if (inlineStyle) {
            const inlineColors = extractStyleColors(inlineStyle);
            if (inlineColors.iconHex) nodeColor = inlineColors.iconHex;
            if (inlineColors.lineHex) cableColor = inlineColors.lineHex;
        }

        const point = getFirstByLocal(p, "Point");
        const line = getFirstByLocal(p, "LineString");

        if (point) {
            const coords = getFirstByLocal(point, "coordinates")?.textContent;
            if (coords) {
                const [lng, lat] = coords.trim().split(',').map(parseFloat);
                if (!isNaN(lat) && !isNaN(lng)) {
                    rawPoints.push({ name, lat, lng, color: nodeColor, notes: description, tempTags: currentTags });
                }
            }
        }
        else if (line) {
            const coordsStr = getFirstByLocal(line, "coordinates")?.textContent;
            if (coordsStr) {
                const points = coordsStr.trim().split(/\s+/).map(pair => {
                    const [lng, lat] = pair.split(',').map(parseFloat);
                    return { lat, lng };
                }).filter(pt => !isNaN(pt.lat));

                if (points.length > 1) {
                    rawLines.push({ name, points, color: cableColor, notes: description, tempTags: currentTags });
                }
            }
        }
        else {
            const polygon = getFirstByLocal(p, "Polygon");
            if (polygon) {
                const coordString = getFirstByLocal(polygon, "coordinates")?.textContent;
                if (coordString) {
                    const points = coordString.trim().split(/\s+/).map(c => {
                        const [lng, lat] = c.split(',').map(Number);
                        return { lat, lng };
                    }).filter(pt => !isNaN(pt.lat) && !isNaN(pt.lng));

                    if (points.length >= 3) {
                        let fillColor = cableColor || nodeColor || '#3b82f6';
                        let fillOpacity = 40;
                        let outlineColor = cableColor || nodeColor || '#3b82f6';
                        let colorOpacity = 100;

                        // Check if we mapped PolyStyle and LineStyle specifically
                        if (styleUrl && polyStyleMap[styleUrl]) {
                            const polyRes = kmlColorToHexAndOpacity(polyStyleMap[styleUrl]);
                            fillColor = polyRes.hex;
                            fillOpacity = polyRes.opacity;
                        }
                        if (styleUrl && lineStyleMap[styleUrl]) {
                            const lineRes = kmlColorToHexAndOpacity(lineStyleMap[styleUrl]);
                            outlineColor = lineRes.hex;
                            colorOpacity = lineRes.opacity;
                        }

                        if (inlineStyle) {
                            const inlineColors = extractStyleColors(inlineStyle);
                            if (inlineColors.polyColorRaw) {
                                const polyRes = kmlColorToHexAndOpacity(inlineColors.polyColorRaw);
                                fillColor = polyRes.hex;
                                fillOpacity = polyRes.opacity;
                            }
                            if (inlineColors.lineColorRaw) {
                                const lineRes = kmlColorToHexAndOpacity(inlineColors.lineColorRaw);
                                outlineColor = lineRes.hex;
                                colorOpacity = lineRes.opacity;
                            }
                        }

                        rawAreas.push({ name, positions: points, color: outlineColor, colorOpacity, fillColor, fillOpacity, notes: description, tempTags: currentTags });
                    }
                }
            }
        }
    };

    // Função de travessia inteligente que acumula os nomes das pastas
    const traverse = (node, pathTags = []) => {
        let nodeTags = [...pathTags];

        // Remove prefixos como 'kml:' para garantir compatibilidade com qualquer software gerador
        const cleanNodeName = (node.localName || node.nodeName || '').replace(/^.*:/, '');

        if (cleanNodeName === 'Folder') {
            // Busca o nome da pasta também ignorando prefixos
            const nameNode = Array.from(node.children).find(c => (c.localName || c.nodeName || '').replace(/^.*:/, '') === 'name');
            if (nameNode && nameNode.textContent) {
                const folderName = unescapeXML(nameNode.textContent.trim()).toUpperCase();
                if (folderName && !nodeTags.includes(folderName)) {
                    nodeTags.push(folderName);
                }
            }
        }

        if (cleanNodeName === 'Placemark') {
            processPlacemark(node, nodeTags);
        }

        // O loop varre todos os filhos sem se importar com o tipo restrito de tag
        for (let i = 0; i < node.children.length; i++) {
            traverse(node.children[i], nodeTags);
        }
    };

    traverse(xmlDoc.documentElement, []);

    // 3. GERAÇÃO DOS ITENS
    if (rawPoints.length === 0 && rawLines.length === 0 && rawAreas.length === 0) return [];

    const createdNodes = [];
    const newItems = [];

    // Nós
    rawPoints.forEach((pt, index) => {
        const type = guessTypeByName(pt.name);

        const nodeId = `imp_node_${Date.now()}_${index}`;

        const newNode = {
            id: nodeId,
            type: type,
            name: pt.name,
            lat: pt.lat,
            lng: pt.lng,
            ports: 0,
            parentId: null,
            notes: pt.notes,
            // Injeta a cor do KML ou força Branco se não existir
            color: pt.color || '#ffffff',
            _tempTagNames: pt.tempTags || [] // Mantém a lógica de tags importadas
        };
        createdNodes.push(newNode);
        newItems.push(newNode);
    });

    // Cabos
    rawLines.forEach((line, index) => {
        const startPt = line.points[0];
        const endPt = line.points[line.points.length - 1];

        const findNearestNode = (lat, lng) => {
            let nearest = null;
            let minDist = 0.0002;
            createdNodes.forEach(node => {
                const d = Math.sqrt(Math.pow(node.lat - lat, 2) + Math.pow(node.lng - lng, 2));
                if (d < minDist) {
                    minDist = d;
                    nearest = node;
                }
            });
            return nearest;
        };

        const nodeA = findNearestNode(startPt.lat, startPt.lng);
        const nodeB = findNearestNode(endPt.lat, endPt.lng);

        newItems.push({
            id: `imp_cable_${Date.now()}_${index}`,
            type: 'CABLE',
            name: line.name || `Cabo ${index}`,
            fromNode: nodeA ? nodeA.id : null,
            toNode: nodeB ? nodeB.id : null,
            ports: 12,
            waypoints: line.points.slice(1, -1),
            // Na especificação KML 2.2, cabos sem <color> em <LineStyle> têm cor padrão branca (#ffffff)
            color: line.color || '#ffffff',
            _startCoords: startPt,
            _endCoords: endPt,
            notes: line.notes,
            _tempTagNames: line.tempTags || []
        });
    });

    // Áreas
    rawAreas.forEach((area, index) => {
        newItems.push({
            id: `imp_area_${Date.now()}_${index}`,
            type: 'AREA',
            name: area.name || `Área ${index}`,
            positions: area.positions,
            color: area.color || '#3b82f6',
            colorOpacity: area.colorOpacity !== undefined ? area.colorOpacity : 100,
            fillColor: area.fillColor || '#3b82f6',
            fillOpacity: area.fillOpacity !== undefined ? area.fillOpacity : 40,
            notes: area.notes,
            _tempTagNames: area.tempTags || []
        });
    });

    return newItems;
};
// Busca candidatos próximos para uma coordenada específica
export const findNearbyCandidates = (targetLat, targetLng, allNodes, limit = 3) => {
    // Raio de busca expandido para sugestão (ex: ~100 metros)
    const SEARCH_RADIUS = 0.001;

    const candidates = allNodes
        .map(node => {
            const dist = Math.sqrt(Math.pow(node.lat - targetLat, 2) + Math.pow(node.lng - targetLng, 2));
            // Converte graus para metros (aproximado) para exibir ao usuário
            // 1 grau lat ~ 111km. 0.00001 ~ 1.1m
            const meters = Math.round(dist * 111320);
            return { node, dist, meters };
        })
        .filter(item => item.dist < SEARCH_RADIUS)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, limit);

    return candidates;
};
// --- ANÁLISE DE DUPLICATAS ---
export const analyzeDuplicates = (newItems, existingItems) => {
    // Distância de ~5 metros para considerar "suspeito"
    const THRESHOLD = 0.00005;

    const cleanItems = [];
    const conflicts = [];

    newItems.forEach(newItem => {
        let match = null;

        // 1. Verifica CABOS e ÁREAS (Pelo nome exato)
        if (newItem.type === 'CABLE' || newItem.type === 'AREA') {
            match = existingItems.find(existing =>
                existing.type === newItem.type &&
                newItem.name && existing.name &&
                String(newItem.name).trim() === String(existing.name).trim()
            );
        }
        // 2. Verifica NÓS (Distância + Tipo)
        else {
            match = existingItems.find(existing => {
                if (existing.type !== newItem.type) return false;

                const dLat = Math.abs(existing.lat - newItem.lat);
                const dLng = Math.abs(existing.lng - newItem.lng);

                // Se está muito perto
                if (dLat < THRESHOLD && dLng < THRESHOLD) {
                    return true;
                }
                return false;
            });
        }

        if (match) {
            conflicts.push({
                newItem: newItem,
                existingItem: match,
                reason: newItem.type === 'CABLE' ? 'Nome Idêntico' : 'Localização Coincidente'
            });
        } else {
            cleanItems.push(newItem);
        }
    });

    return { cleanItems, conflicts };
};
//==================================================//



// CÁLCULO DE DISTÂNCIA E METRIFICAÇÃO =============//
// 1. Fórmula de Haversine (Distância entre dois pontos GPS em metros)
export const getDistanceInMeters = (lat1, lon1, lat2, lon2) => {
    if (!lat1 || !lon1 || !lat2 || !lon2) return 0;

    const R = 6371e3; // Raio da Terra em metros
    const toRad = (val) => val * Math.PI / 180;

    const φ1 = toRad(lat1);
    const φ2 = toRad(lat2);
    const Δφ = toRad(lat2 - lat1);
    const Δλ = toRad(lon2 - lon1);

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) *
        Math.sin(Δλ / 2) * Math.sin(Δλ / 2);

    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return R * c; // Retorna metros
};
// 2. Calcula comprimento total de um cabo (considerando curvas)
export const calculateCableLength = (cable, allItems) => {
    const nodeA = allItems.find(i => i.id === cable.fromNode);
    const nodeB = allItems.find(i => i.id === cable.toNode);

    if (!nodeA || !nodeB) return 0;

    let totalDistance = 0;
    let currentPoint = { lat: nodeA.lat, lng: nodeA.lng };

    // Se tiver curvas (waypoints), soma segmento por segmento
    if (cable.waypoints && cable.waypoints.length > 0) {
        cable.waypoints.forEach(wp => {
            totalDistance += getDistanceInMeters(currentPoint.lat, currentPoint.lng, wp.lat, wp.lng);
            currentPoint = wp; // O ponto atual avança para a curva
        });
    }

    // Soma o último segmento (da última curva até o destino)
    totalDistance += getDistanceInMeters(currentPoint.lat, currentPoint.lng, nodeB.lat, nodeB.lng);

    return totalDistance;
};
//==================================================//



// Função auxiliar para apagar imagens do Storage =//
const deleteNodeImages = async (node) => {
    // Se o node não tem fotos, não faz nada
    if (!node.photos || node.photos.length === 0) return;

    const deletePromises = node.photos.map(photo => {
        // Precisamos do 'path' (caminho interno) para apagar.
        // Se no teu sistema antigo só salvavas a 'url', teremos de tentar extrair o path
        // Mas assumindo que segues o padrão novo que fizemos no backup:

        let pathToDelete = photo.path;

        // FALLBACK: Se não tiver 'path' salvo, tentamos adivinhar ou usar a URL
        // (Geralmente é melhor ter o path salvo no objeto da foto)
        if (!pathToDelete) {
            console.warn("Imagem sem path definido, ignorando:", photo.url);
            return Promise.resolve();
        }

        const imageRef = ref(storage, pathToDelete);

        // Retorna a promessa de delete (com tratamento de erro individual)
        return deleteObject(imageRef).catch(error => {
            // Se a imagem já não existir (404), não tem problema, segue o jogo
            if (error.code === 'storage/object-not-found') {
                return;
            }
            console.error("Erro ao apagar imagem do storage:", error);
        });
    });

    // Espera todas as imagens serem apagadas
    await Promise.all(deletePromises);
};
//=================================================//