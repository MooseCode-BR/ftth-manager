/*
 * Catálogo centralizado de especificações técnicas por tipo de item (FTTH / ISP).
 * O tipo OBJECT é explicitamente excluído.
 */

export const ITEM_SPEC_SCHEMAS = {
    // =========================================================================
    // A. ITENS DE MAPA
    // =========================================================================
    CABLE: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Furukawa, Prysmian, Fibracem' },
        { key: 'model', label: 'Modelo / Código', type: 'text', placeholder: 'Ex: CFOA-SM-AS80-S, ASU-80' },
        {
            key: 'fiberType',
            label: 'Tipo de Fibra',
            type: 'select',
            options: ['SM G.652D', 'SM G.657A1', 'SM G.657A2', 'SM G.657B3', 'MM OM3', 'MM OM4', 'Outro'],
        },
        {
            key: 'construction',
            label: 'Construção / Aplicação',
            type: 'select',
            options: [
                'AS (Autossustentado)',
                'ASU (Tubo Único)',
                'Drop Flat',
                'Drop Circular',
                'Subterrâneo / Duto',
                'Blindado / Armado',
                'Interno / Tight Buffer',
            ],
        },
        { key: 'maxSpan', label: 'Vão Máximo', type: 'text', placeholder: 'Ex: 80', unit: 'm' },
        {
            key: 'jacket',
            label: 'Tipo de Capa',
            type: 'select',
            options: ['NR (Normal)', 'RC (Retardante à Chama)', 'LSZH', 'PE (Externo UV)'],
        },
        { key: 'batch', label: 'Lote / Ano de Fabricação', type: 'text', placeholder: 'Ex: Lote 2026-04' },
    ],

    CTO: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Fibracem, Furukawa, Intelbras' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: CTO 16F Conectorizada, NAP-16' },
        {
            key: 'capacity',
            label: 'Capacidade de Atendimentos',
            type: 'select',
            options: ['8', '16', '24', '32', 'Outro'],
        },
        {
            key: 'connector',
            label: 'Conectorização',
            type: 'select',
            options: ['SC/APC', 'SC/UPC', 'Pré-conectorizada (Fast)', 'Fusão Direta'],
        },
        {
            key: 'ipRating',
            label: 'Grau de Proteção (IP)',
            type: 'select',
            options: ['IP65', 'IP66', 'IP67', 'IP68'],
        },
        {
            key: 'mounting',
            label: 'Instalação',
            type: 'select',
            options: ['Poste', 'Cordoalha / Aéreo', 'Fachada / Parede', 'Subterrâneo'],
        },
        { key: 'assetCode', label: 'Código / Patrimônio', type: 'text', placeholder: 'Ex: CTO-042 / Poste #412' },
    ],

    CEO: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Fibracem, Furukawa, CommScope' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: CEO-SVT, FOSC-400' },
        {
            key: 'spliceCapacity',
            label: 'Capacidade de Fusões',
            type: 'select',
            options: ['24F', '36F', '48F', '72F', '96F', '144F', '288F'],
        },
        { key: 'trays', label: 'Nº de Bandejas', type: 'text', placeholder: 'Ex: 4' },
        {
            key: 'sealing',
            label: 'Tipo de Vedação',
            type: 'select',
            options: ['Mecânica', 'Termocontrátil', 'Gel'],
        },
        {
            key: 'ipRating',
            label: 'Grau de Proteção (IP)',
            type: 'select',
            options: ['IP65', 'IP67', 'IP68'],
        },
        {
            key: 'mounting',
            label: 'Instalação',
            type: 'select',
            options: ['Poste', 'Cordoalha / Aéreo', 'Caixa Subterrânea'],
        },
    ],

    POP: [
        {
            key: 'structureType',
            label: 'Tipo de Estrutura',
            type: 'select',
            options: ['Sala Própria', 'Container / Shelter', 'Rack Outdoor', 'Colocation / Data Center'],
        },
        { key: 'address', label: 'Endereço / Referência', type: 'text', placeholder: 'Ex: Av. Central, 1200' },
        {
            key: 'powerSupply',
            label: 'Alimentação Elétrica',
            type: 'select',
            options: ['110V AC', '220V AC', '380V Trifásico', '-48V DC', 'Solar / Híbrido'],
        },
        { key: 'autonomy', label: 'Autonomia / Nobreak / Baterias', type: 'text', placeholder: 'Ex: 8h — Banco 48V 200Ah' },
        {
            key: 'cooling',
            label: 'Climatização',
            type: 'select',
            options: ['Ar-condicionado Split', 'Ar de Precisão', 'Ventilação Forçada', 'Sem Climatização'],
        },
        { key: 'contact', label: 'Responsável / Acesso', type: 'text', placeholder: 'Ex: Chave na matriz / João' },
    ],

    TOWER: [
        { key: 'brand', label: 'Fabricante / Modelo', type: 'text', placeholder: 'Ex: Metalúrgica X / Autoportante' },
        {
            key: 'structureType',
            label: 'Tipo de Estrutura',
            type: 'select',
            options: ['Estaiada', 'Autoportante', 'Poste Metálico / Monoposte', 'Topo de Prédio'],
        },
        { key: 'height', label: 'Altura', type: 'text', placeholder: 'Ex: 30', unit: 'm' },
        { key: 'windLoad', label: 'Carga / Vento Máx.', type: 'text', placeholder: 'Ex: 140', unit: 'km/h' },
        {
            key: 'grounding',
            label: 'Aterramento / SPDA',
            type: 'select',
            options: ['Sim (Laudo OK)', 'Sim (Sem laudo)', 'Não possui'],
        },
        {
            key: 'beacon',
            label: 'Balizamento Noturno',
            type: 'select',
            options: ['LED Solar', 'LED Elétrico', 'Não aplicável'],
        },
        { key: 'powerAutonomy', label: 'Alimentação / Autonomia', type: 'text', placeholder: 'Ex: 220V AC + Retificadora 48V 6h' },
    ],

    POST: [
        {
            key: 'material',
            label: 'Tipo / Material',
            type: 'select',
            options: ['Concreto Circular', 'Concreto Duplo T', 'Madeira', 'Metálico', 'Fibra'],
        },
        { key: 'height', label: 'Altura', type: 'text', placeholder: 'Ex: 11', unit: 'm' },
        { key: 'nominalLoad', label: 'Esforço Nominal', type: 'text', placeholder: 'Ex: 300', unit: 'daN' },
        { key: 'utility', label: 'Concessionária / Proprietário', type: 'text', placeholder: 'Ex: Energisa, CPFL, Próprio' },
        { key: 'plateCode', label: 'Código / Plaquetagem', type: 'text', placeholder: 'Ex: BAR-04812' },
        {
            key: 'sharingStatus',
            label: 'Compartilhamento',
            type: 'select',
            options: ['Regularizado', 'Pendente de Projeto', 'Próprio'],
        },
    ],

    AREA: [
        {
            key: 'areaType',
            label: 'Tipo de Área',
            type: 'select',
            options: ['Bairro / Cobertura', 'Condomínio', 'Projeto de Expansão', 'Zona de Risco', 'Área Comercial', 'Outro'],
        },
        { key: 'estimatedHps', label: 'Domicílios / HPs Estimados', type: 'text', placeholder: 'Ex: 350 HPs' },
        {
            key: 'status',
            label: 'Status',
            type: 'select',
            options: ['Ativo', 'Em Construção', 'Planejamento', 'Saturado'],
        },
        { key: 'ownerTeam', label: 'Responsável / Equipe', type: 'text', placeholder: 'Ex: Equipe Norte' },
    ],

    // =========================================================================
    // B. EQUIPAMENTOS E COMPONENTES INTERNOS
    // =========================================================================
    OLT: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Huawei, ZTE, Fiberhome, Datacom' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: MA5800-X7, C600, AN6000-17' },
        {
            key: 'ponTech',
            label: 'Tecnologia PON',
            type: 'select',
            options: ['GPON', 'EPON', 'XG-PON', 'XGS-PON', 'Combo PON'],
        },
        { key: 'mgmtIp', label: 'IP de Gerência', type: 'text', placeholder: 'Ex: 10.0.10.2' },
        { key: 'serial', label: 'Nº de Série / Patrimônio', type: 'text', placeholder: 'Ex: SN210235...' },
        { key: 'firmware', label: 'Firmware / Versão', type: 'text', placeholder: 'Ex: V100R021C10' },
        {
            key: 'powerSupply',
            label: 'Alimentação',
            type: 'select',
            options: ['-48V DC', '110/220V AC', 'Dupla AC + DC'],
        },
    ],

    SWITCH: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Mikrotik, Huawei, Datacom, Cisco' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: CRS326-24S+2Q+, S5735' },
        {
            key: 'layer',
            label: 'Camada',
            type: 'select',
            options: ['L2 (Gerenciável)', 'L2+', 'L3', 'Não Gerenciável'],
        },
        { key: 'interfacesSummary', label: 'Interfaces / Velocidade', type: 'text', placeholder: 'Ex: 24x SFP+ 10G + 2x QSFP+' },
        { key: 'mgmtIp', label: 'IP de Gerência', type: 'text', placeholder: 'Ex: 10.0.10.5' },
        { key: 'serial', label: 'Nº de Série / Patrimônio', type: 'text', placeholder: 'Ex: PAT-1044' },
        {
            key: 'powerSupply',
            label: 'Alimentação',
            type: 'select',
            options: ['AC', '-48V DC', 'Dupla / Redundante', 'PoE In'],
        },
    ],

    ROUTER: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Mikrotik, Huawei, Juniper, Cisco' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: CCR2216, NE8000 M4' },
        {
            key: 'role',
            label: 'Função na Rede',
            type: 'select',
            options: ['Borda / BGP', 'Concentrador PPPoE / BNG', 'CGNAT', 'Core / MPLS', 'Acesso'],
        },
        { key: 'mgmtIp', label: 'IP de Gerência', type: 'text', placeholder: 'Ex: 10.0.0.1' },
        { key: 'serial', label: 'Nº de Série / Patrimônio', type: 'text', placeholder: 'Ex: SN-99210' },
        { key: 'firmware', label: 'Firmware / OS', type: 'text', placeholder: 'Ex: RouterOS 7.16' },
    ],

    DIO: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Furukawa, Fibracem, 2Flex' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: DIO B48 1U, DIO A270' },
        {
            key: 'rackUnit',
            label: 'Padrão / Altura Rack',
            type: 'select',
            options: ['1U 19"', '2U 19"', '3U 19"', '4U 19"', 'Parede'],
        },
        {
            key: 'coupler',
            label: 'Tipo de Acoplador',
            type: 'select',
            options: ['SC/APC', 'SC/UPC', 'LC/APC', 'LC/UPC', 'FC'],
        },
        { key: 'capacityFo', label: 'Capacidade Total (FO)', type: 'text', placeholder: 'Ex: 48F, 72F, 144F' },
    ],

    POE: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Volt, CCN, Intelbras, Ubiquiti' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: Patch Panel PoE 8P, Nobreak DC' },
        {
            key: 'voltage',
            label: 'Tensão de Saída',
            type: 'select',
            options: ['24V Passivo', '48V Passivo', '48V 802.3af/at (Ativo)', '24V/48V Selecionável'],
        },
        { key: 'power', label: 'Potência / Corrente Máx.', type: 'text', placeholder: 'Ex: 120W / 5A' },
        { key: 'mgmtIp', label: 'IP de Gerência', type: 'text', placeholder: 'Ex: 10.0.20.15' },
    ],

    CAMERA: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Intelbras, Hikvision, Dahua' },
        { key: 'model', label: 'Modelo', type: 'text', placeholder: 'Ex: VIP 3230 B, DS-2CD2043G2' },
        {
            key: 'resolution',
            label: 'Resolução',
            type: 'select',
            options: ['2MP (Full HD)', '4MP', '5MP', '8MP (4K)'],
        },
        { key: 'accessIp', label: 'IP de Acesso', type: 'text', placeholder: 'Ex: 10.0.30.50' },
        {
            key: 'powerSupply',
            label: 'Alimentação',
            type: 'select',
            options: ['PoE 802.3af', '12V DC', '24V AC'],
        },
        { key: 'coverage', label: 'Direção / Cobertura', type: 'text', placeholder: 'Ex: Portão principal / Rack 1' },
    ],

    SPLITTER: [
        { key: 'brand', label: 'Marca / Fabricante', type: 'text', placeholder: 'Ex: Fibracem, Furukawa, 2Flex' },
        {
            key: 'splitterType',
            label: 'Tipo',
            type: 'select',
            options: ['Balanceado (PLC)', 'Desbalanceado (FBT)'],
        },
        { key: 'ratio', label: 'Proporção / Razão', type: 'text', placeholder: 'Ex: 1:8, 1:16, 10/90' },
        {
            key: 'connector',
            label: 'Conectorização',
            type: 'select',
            options: ['Conectorizado SC/APC', 'Conectorizado SC/UPC', 'Sem Conector (Fusão)'],
        },
        {
            key: 'packaging',
            label: 'Encapsulamento',
            type: 'select',
            options: ['Mini Módulo (Aço)', 'Caixa LGX / Módulo', 'Bandeja'],
        },
        { key: 'attenuation', label: 'Atenuação Nominal', type: 'text', placeholder: 'Ex: 10,5', unit: 'dB' },
    ],
};

/**
 * Retorna o schema de especificações para um tipo de item, ou null para OBJECT / tipos sem schema.
 */
export const getSpecSchemaForType = (type) => {
    if (!type || type === 'OBJECT') return null;
    return ITEM_SPEC_SCHEMAS[type] || null;
};

/**
 * Limpa campos vazios e mantém apenas chaves válidas do schema.
 * Retorna objeto sanitizado ou null se nada foi preenchido.
 */
export const sanitizeSpecs = (specs, type) => {
    if (!specs || typeof specs !== 'object') return null;
    const schema = getSpecSchemaForType(type);
    if (!schema) return null;

    const validKeys = new Set(schema.map((f) => f.key));
    const cleaned = {};
    Object.entries(specs).forEach(([k, v]) => {
        if (!validKeys.has(k)) return;
        const trimmed = String(v ?? '').trim();
        if (trimmed) cleaned[k] = trimmed;
    });

    return Object.keys(cleaned).length > 0 ? cleaned : null;
};

/**
 * Retorna lista ordenada de especificações preenchidas prontas para exibição.
 */
export const getFilledSpecs = (item) => {
    if (!item || !item.specs || typeof item.specs !== 'object') return [];
    const schema = getSpecSchemaForType(item.type);
    if (!schema) return [];

    const result = [];
    schema.forEach((field) => {
        const raw = item.specs[field.key];
        const value = String(raw ?? '').trim();
        if (!value) return;
        const displayValue =
            field.unit && !value.toLowerCase().endsWith(field.unit.toLowerCase())
                ? `${value} ${field.unit}`
                : value;
        result.push({
            key: field.key,
            label: field.label,
            value: displayValue,
        });
    });

    return result;
};
