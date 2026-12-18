import { SimulationSettings, StationConfig, Subtask } from '../types/simulation';

export const DEFAULT_ZONES: string[] = [
  'Chasis',
  'Tren Motriz',
  'Eléctrica y Carrocería',
  'Calidad y Fluidos',
];

function st(
  id: string,
  name: string,
  timeSec: number,
  canSwitchSide = true
): Subtask {
  return { id, name, timeSec, canSwitchSide };
}

export function sumSubtasks(subtasks: Subtask[]): number {
  return subtasks.reduce((acc, item) => acc + Math.max(0, Number(item.timeSec) || 0), 0);
}

export function syncStationFromSubtasks(station: StationConfig): StationConfig {
  const leftTimeSec = sumSubtasks(station.leftSubtasks);
  const rightTimeSec = sumSubtasks(station.rightSubtasks);
  return {
    ...station,
    leftTimeSec,
    rightTimeSec,
    leftTask:
      station.leftSubtasks.length > 0
        ? station.leftSubtasks.map((s) => s.name).join(' · ')
        : 'Sin subtareas asignadas',
    rightTask:
      station.rightSubtasks.length > 0
        ? station.rightSubtasks.map((s) => s.name).join(' · ')
        : 'Sin subtareas asignadas',
  };
}

export function ensureStationSubtasks(station: StationConfig): StationConfig {
  const base = BASE_STATIONS.find((b) => b.id === station.id);

  const normalizeList = (
    list: Subtask[] | undefined,
    fallbackList: Subtask[],
    prefix: string,
    fallbackName: string,
    fallbackTime: number,
    allowEmpty: boolean
  ): Subtask[] => {
    if (!Array.isArray(list)) {
      return fallbackList.length > 0
        ? fallbackList.map((s) => ({ ...s }))
        : [st(prefix, fallbackName, fallbackTime, true)];
    }
    if (list.length === 0) {
      if (allowEmpty) return [];
      return fallbackList.length > 0
        ? fallbackList.map((s) => ({ ...s }))
        : [st(prefix, fallbackName, fallbackTime, true)];
    }
    return list.map((item) => {
      const match = fallbackList.find((b) => b.id === item.id);
      return {
        ...item,
        canSwitchSide:
          typeof item.canSwitchSide === 'boolean'
            ? item.canSwitchSide
            : match
              ? match.canSwitchSide
              : true,
        lockedToStation: Boolean(item.lockedToStation),
      };
    });
  };

  const hasExplicitLeftArray = Array.isArray(station.leftSubtasks);
  const hasExplicitRightArray = Array.isArray(station.rightSubtasks);
  const allowEmptyBoth = hasExplicitLeftArray && hasExplicitRightArray;

  const leftSubtasks = normalizeList(
    station.leftSubtasks,
    base?.leftSubtasks ?? [],
    `s${station.id}-l1`,
    station.leftTask || 'Subtarea izquierda',
    station.leftTimeSec,
    allowEmptyBoth ||
      (hasExplicitRightArray && station.rightSubtasks.length > 0)
  );
  const rightSubtasks = normalizeList(
    station.rightSubtasks,
    base?.rightSubtasks ?? [],
    `s${station.id}-r1`,
    station.rightTask || 'Subtarea derecha',
    station.rightTimeSec,
    allowEmptyBoth ||
      (hasExplicitLeftArray && station.leftSubtasks.length > 0)
  );

  return syncStationFromSubtasks({
    ...station,
    leftSubtasks,
    rightSubtasks,
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  });
}

function consolidateSideSubtasks(
  subtasks: Subtask[],
  stationId: number,
  side: 'left' | 'right',
  fallbackLabel: string
): Subtask[] {
  if (subtasks.length <= 1) {
    return subtasks.map((s) => ({ ...s }));
  }
  const totalSec = Math.max(1, sumSubtasks(subtasks));
  const combinedName =
    subtasks
      .map((s) => s.name.trim())
      .filter(Boolean)
      .join(' · ') || fallbackLabel;
  const anyLocked = subtasks.some((s) => Boolean(s.lockedToStation));
  const allSwitchable = subtasks.every((s) => Boolean(s.canSwitchSide));
  return [
    {
      id: subtasks[0].id || `peak-s${stationId}-${side}`,
      name: combinedName,
      timeSec: totalSec,
      canSwitchSide: allSwitchable,
      lockedToStation: anyLocked,
    },
  ];
}

export function consolidateStationsToSingleSubtask(
  stations: StationConfig[]
): StationConfig[] {
  return stations.map((st) =>
    syncStationFromSubtasks({
      ...st,
      leftSubtasks: consolidateSideSubtasks(
        st.leftSubtasks,
        st.id,
        'left',
        `Operación ${st.code} Izq`
      ),
      rightSubtasks: consolidateSideSubtasks(
        st.rightSubtasks,
        st.id,
        'right',
        `Operación ${st.code} Der`
      ),
    })
  );
}

const RAW_BASE_STATIONS: StationConfig[] = [
  {
    id: 1,
    code: 'E01',
    name: 'Bastidor y Placa VIN',
    zone: 'Chasis',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 28,
    rightTimeSec: 24,
    leftSubtasks: [
      st('e01-l1', 'Posicionar bastidor tubular en carro', 12, true),
      st('e01-l2', 'Alinear guías de sujeción izquierdas', 9, false),
      st('e01-l3', 'Verificar nivelación de bancada', 7, true),
    ],
    rightSubtasks: [
      st('e01-r1', 'Grabar número VIN en pipa de dirección', 11, true),
      st('e01-r2', 'Fijar soportes traseros derechos', 8, false),
      st('e01-r3', 'Colocar etiqueta de trazabilidad', 5, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 2,
    code: 'E02',
    name: 'Columna de Dirección',
    zone: 'Chasis',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 32,
    rightTimeSec: 29,
    leftSubtasks: [
      st('e02-l1', 'Engrasar alojamiento inferior y superior', 10, true),
      st('e02-l2', 'Prensar pistas de rodamiento cónicas', 14, true),
      st('e02-l3', 'Colocar guardapolvo izquierdo', 8, false),
    ],
    rightSubtasks: [
      st('e02-r1', 'Insertar tija inferior en columna', 11, true),
      st('e02-r2', 'Roscar contratuerca almenada', 10, true),
      st('e02-r3', 'Aplicar par de apriete calibrado', 8, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 3,
    code: 'E03',
    name: 'Horquilla y Guardabarros',
    zone: 'Chasis',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 34,
    rightTimeSec: 36,
    leftSubtasks: [
      st('e03-l1', 'Insertar barra invertida izquierda', 14, false),
      st('e03-l2', 'Ajustar altura en tija superior', 11, false),
      st('e03-l3', 'Fijar soporte lateral de guardabarros', 9, true),
    ],
    rightSubtasks: [
      st('e03-r1', 'Insertar barra invertida derecha', 14, false),
      st('e03-r2', 'Torquear abrazaderas de tija derecha', 12, false),
      st('e03-r3', 'Fijar guardabarros delantero', 10, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 4,
    code: 'E04',
    name: 'Basculante y Amortiguador',
    zone: 'Chasis',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 39,
    rightTimeSec: 31,
    leftSubtasks: [
      st('e04-l1', 'Presentar basculante en chasis', 15, true),
      st('e04-l2', 'Insertar eje pivote y casquillos', 14, true),
      st('e04-l3', 'Fijar guía deslizante de cadena', 10, false),
    ],
    rightSubtasks: [
      st('e04-r1', 'Acoplar bieletas progresivas', 12, true),
      st('e04-r2', 'Montar monoamortiguador central', 11, true),
      st('e04-r3', 'Torquear tuerca de eje pivote', 8, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 5,
    code: 'E05',
    name: 'Montaje de Bloque Motor',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 54,
    rightTimeSec: 42,
    leftSubtasks: [
      st('e05-l1', 'Izar bloque bicilíndrico con manipulador', 18, true),
      st('e05-l2', 'Alinear orejetas izquierdas al chasis', 14, false),
      st('e05-l3', 'Insertar pernos pasantes principales', 12, true),
      st('e05-l4', 'Apretar tapa lateral del alternador', 10, false),
    ],
    rightSubtasks: [
      st('e05-r1', 'Colocar espaciadores de bancada derecha', 12, false),
      st('e05-r2', 'Acoplar tirante superior derecho', 11, false),
      st('e05-r3', 'Torquear secuencia de 4 pernos de motor', 13, true),
      st('e05-r4', 'Verificar holgura de basculante-cárter', 6, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 6,
    code: 'E06',
    name: 'Transmisión y Cadena',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 35,
    rightTimeSec: 27,
    leftSubtasks: [
      st('e06-l1', 'Instalar piñón de ataque y arandela', 12, false),
      st('e06-l2', 'Tender cadena sellada sobre corona', 14, false),
      st('e06-l3', 'Fijar cubrecadena superior izquierdo', 9, false),
    ],
    rightSubtasks: [
      st('e06-r1', 'Remachar eslabón maestro de cadena', 12, true),
      st('e06-r2', 'Regular tensores simétricos traseros', 9, true),
      st('e06-r3', 'Marcar testigos de alineación', 6, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 7,
    code: 'E07',
    name: 'Rueda Trasera y Freno',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 31,
    rightTimeSec: 37,
    leftSubtasks: [
      st('e07-l1', 'Posicionar rueda trasera y porta-corona', 14, true),
      st('e07-l2', 'Insertar eje pasante trasero', 10, true),
      st('e07-l3', 'Colocar casquillo separador izquierdo', 7, false),
    ],
    rightSubtasks: [
      st('e07-r1', 'Alinear disco trasero en pinza flotante', 12, false),
      st('e07-r2', 'Fijar soporte de pinza y latiguillo', 11, false),
      st('e07-r3', 'Instalar sensor ABS trasero y torquear eje', 14, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 8,
    code: 'E08',
    name: 'Rueda Delantera y Discos',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 35,
    rightTimeSec: 34,
    leftSubtasks: [
      st('e08-l1', 'Montar rueda delantera en horquilla', 14, true),
      st('e08-l2', 'Fijar pinza radial izquierda', 12, false),
      st('e08-l3', 'Apretar tornillos prisioneros izquierdos', 9, false),
    ],
    rightSubtasks: [
      st('e08-r1', 'Insertar eje delantero y tuerca central', 12, true),
      st('e08-r2', 'Fijar pinza radial derecha', 12, false),
      st('e08-r3', 'Instalar sensor de velocidad ABS frontal', 10, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 9,
    code: 'E09',
    name: 'Sistema de Escape',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 30,
    rightTimeSec: 44,
    leftSubtasks: [
      st('e09-l1', 'Colocar junta y colector izquierdo', 13, false),
      st('e09-l2', 'Conectar sonda lambda primaria', 9, true),
      st('e09-l3', 'Apretar brida de cilindro izquierdo', 8, false),
    ],
    rightSubtasks: [
      st('e09-r1', 'Colocar colector derecho y unión 2-en-1', 15, false),
      st('e09-r2', 'Fijar precámara catalítica inferior', 13, true),
      st('e09-r3', 'Instalar silenciador lateral y protector térmico', 16, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 10,
    code: 'E10',
    name: 'Radiador y Refrigeración',
    zone: 'Tren Motriz',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 36,
    rightTimeSec: 33,
    leftSubtasks: [
      st('e10-l1', 'Fijar soporte superior e inferior de radiador', 14, true),
      st('e10-l2', 'Conectar manguito principal izquierdo', 12, false),
      st('e10-l3', 'Enchufar electroventilador al ramal', 10, true),
    ],
    rightSubtasks: [
      st('e10-r1', 'Acoplar salida de bomba de agua', 13, false),
      st('e10-r2', 'Fijar vaso de expansión derecho', 11, false),
      st('e10-r3', 'Sellar abrazaderas de presión', 9, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 11,
    code: 'E11',
    name: 'Arnés Eléctrico y ECU',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 51,
    rightTimeSec: 39,
    leftSubtasks: [
      st('e11-l1', 'Tender ramal principal por viga izquierda', 16, false),
      st('e11-l2', 'Fijar grapas y pasacables de chasis', 11, true),
      st('e11-l3', 'Conectar relés auxiliares y estátor', 13, true),
      st('e11-l4', 'Instalar bandeja y bornes de batería', 11, true),
    ],
    rightSubtasks: [
      st('e11-r1', 'Montar centralita ECU y amortiguación', 14, true),
      st('e11-r2', 'Fijar regulador-rectificador derecho', 13, false),
      st('e11-r3', 'Instalar caja de fusibles y probar masa', 12, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 12,
    code: 'E12',
    name: 'Inyección y Caja de Aire',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 33,
    rightTimeSec: 35,
    leftSubtasks: [
      st('e12-l1', 'Posicionar caja de filtro de aire', 13, true),
      st('e12-l2', 'Acoplar toberas de admisión izquierdas', 11, false),
      st('e12-l3', 'Conectar sensor IAT de temperatura', 9, true),
    ],
    rightSubtasks: [
      st('e12-r1', 'Montar cuerpo de mariposa doble', 14, true),
      st('e12-r2', 'Conectar riel de inyectores y TPS', 12, true),
      st('e12-r3', 'Fijar conducto ram-air derecho', 9, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 13,
    code: 'E13',
    name: 'Tanque de Combustible',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 34,
    rightTimeSec: 32,
    leftSubtasks: [
      st('e13-l1', 'Conectar acople rápido de gasolina', 12, true),
      st('e13-l2', 'Fijar mangueras de rebose y cánister', 12, true),
      st('e13-l3', 'Enchufar aforador de nivel izquierdo', 10, false),
    ],
    rightSubtasks: [
      st('e13-r1', 'Asentar depósito sobre silentblocks', 13, true),
      st('e13-r2', 'Fijar pernos frontales del tanque', 10, true),
      st('e13-r3', 'Colocar moldura superior derecha', 9, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 14,
    code: 'E14',
    name: 'Manillar y Mandos',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 31,
    rightTimeSec: 38,
    leftSubtasks: [
      st('e14-l1', 'Fijar semimanillar y puño izquierdo', 11, false),
      st('e14-l2', 'Montar maneta de embrague hidráulico', 11, false),
      st('e14-l3', 'Conectar piña multifunción izquierda', 9, false),
    ],
    rightSubtasks: [
      st('e14-r1', 'Instalar acelerador electrónico ride-by-wire', 14, false),
      st('e14-r2', 'Fijar bomba de freno radial derecha', 13, false),
      st('e14-r3', 'Conectar interruptor de arranque y corte', 11, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 15,
    code: 'E15',
    name: 'Tablero TFT y Faro LED',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 29,
    rightTimeSec: 33,
    leftSubtasks: [
      st('e15-l1', 'Fijar araña frontal en tija superior', 12, true),
      st('e15-l2', 'Conectar módulo óptico LED principal', 10, true),
      st('e15-l3', 'Montar intermitente delantero izquierdo', 7, false),
    ],
    rightSubtasks: [
      st('e15-r1', 'Instalar pantalla TFT a color y conector', 13, true),
      st('e15-r2', 'Fijar cúpula aerodinámica frontal', 12, true),
      st('e15-r3', 'Montar intermitente delantero derecho', 8, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 16,
    code: 'E16',
    name: 'Subchasis y Estriberas',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 37,
    rightTimeSec: 34,
    leftSubtasks: [
      st('e16-l1', 'Fijar estribera izquierda y pedal de cambio', 14, false),
      st('e16-l2', 'Montar caballete lateral y sensor corte', 13, false),
      st('e16-l3', 'Colocar estribera trasera izquierda', 10, false),
    ],
    rightSubtasks: [
      st('e16-r1', 'Fijar estribera derecha y pedal de freno', 14, false),
      st('e16-r2', 'Instalar cerradura y pestillo de asiento', 11, true),
      st('e16-r3', 'Colocar estribera trasera derecha', 9, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 17,
    code: 'E17',
    name: 'Carenado y Aerodinámica',
    zone: 'Eléctrica y Carrocería',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 40,
    rightTimeSec: 47,
    leftSubtasks: [
      st('e17-l1', 'Alinear carenado lateral izquierdo', 15, false),
      st('e17-l2', 'Fijar quilla inferior izquierda', 14, false),
      st('e17-l3', 'Colocar espejo retrovisor izquierdo', 11, false),
    ],
    rightSubtasks: [
      st('e17-r1', 'Alinear carenado lateral derecho', 15, false),
      st('e17-r2', 'Fijar quilla inferior derecha y deflector', 13, false),
      st('e17-r3', 'Instalar colín trasero y portamatrículas', 11, true),
      st('e17-r4', 'Montar espejo retrovisor derecho', 8, false),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 18,
    code: 'E18',
    name: 'Llenado de Fluidos',
    zone: 'Calidad y Fluidos',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 38,
    rightTimeSec: 36,
    leftSubtasks: [
      st('e18-l1', 'Purgar circuito de freno delantero al vacío', 19, true),
      st('e18-l2', 'Purgar pinza trasera y verificar tacto', 19, true),
    ],
    rightSubtasks: [
      st('e18-r1', 'Dosificar aceite sintético de motor', 13, true),
      st('e18-r2', 'Llenar y purgar circuito refrigerante', 14, true),
      st('e18-r3', 'Cargar combustible de prueba en depósito', 9, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 19,
    code: 'E19',
    name: 'Diagnóstico OBD y Luces',
    zone: 'Calidad y Fluidos',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 35,
    rightTimeSec: 28,
    leftSubtasks: [
      st('e19-l1', 'Conectar interfaz OBD y flashear mapa ECU', 16, true),
      st('e19-l2', 'Activar autodiagnóstico de válvulas ABS', 11, true),
      st('e19-l3', 'Borrar códigos de montaje inicial', 8, true),
    ],
    rightSubtasks: [
      st('e19-r1', 'Calibrar haz de faro LED en regloscopio', 15, true),
      st('e19-r2', 'Verificar intermitentes, claxon y luz freno', 13, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
  {
    id: 20,
    code: 'E20',
    name: 'Banco de Rodillos y QA',
    zone: 'Calidad y Fluidos',
    leftTask: '',
    rightTask: '',
    leftTimeSec: 41,
    rightTimeSec: 36,
    leftSubtasks: [
      st('e20-l1', 'Arrancar motor y verificar ralentí estable', 13, true),
      st('e20-l2', 'Probar secuencia completa de 6 marchas', 16, false),
      st('e20-l3', 'Validar frenada ABS en rodillos', 12, true),
    ],
    rightSubtasks: [
      st('e20-r1', 'Revisar ausencia de fugas de fluidos', 12, true),
      st('e20-r2', 'Inspeccionar acabado estético de carenado', 14, true),
      st('e20-r3', 'Aplicar sello QA y liberar unidad', 10, true),
    ],
    leftEfficiency: 1,
    rightEfficiency: 1,
    kaizenBoost: false,
  },
];

export const BASE_STATIONS: StationConfig[] = RAW_BASE_STATIONS.map(syncStationFromSubtasks);

export const DEFAULT_SETTINGS: SimulationSettings = {
  taktTimeSec: 44,
  transferTimeSec: 2.5,
  flowMode: 'synchronous',
  bufferCapacity: 0,
  speedMultiplier: 4,
  stochasticVariability: false,
  preloadedLine: false,
  peakBalancingMode: false,
};

export interface PresetScenario {
  id: string;
  label: string;
  description: string;
  settings: Partial<SimulationSettings>;
  buildStations: () => StationConfig[];
}

export const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: 'baseline',
    label: 'Línea Base (Desbalanceada)',
    description:
      'Configuración inicial con cuellos de botella en E05 (Motor), E11 (Arnés) y E17 (Carenado) más asimetría entre lado izquierdo y derecho.',
    settings: {
      taktTimeSec: 44,
      transferTimeSec: 2.5,
      flowMode: 'buffered',
      bufferCapacity: 1,
    },
    buildStations: () =>
      BASE_STATIONS.map((s) => ({
        ...s,
        leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
        rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
      })),
  },
  {
    id: 'high_demand',
    label: 'Alta Demanda (Takt 38 s)',
    description:
      'Objetivo exigente de 94.7 motos/hora que expone estaciones sobrecargadas y acumulación de WIP.',
    settings: {
      taktTimeSec: 38,
      transferTimeSec: 2.0,
      flowMode: 'buffered',
      bufferCapacity: 1,
    },
    buildStations: () =>
      BASE_STATIONS.map((s) => {
        const clone: StationConfig = {
          ...s,
          leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
          rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
        };
        if (s.id === 5) {
          clone.leftSubtasks[0].timeSec += 2;
          clone.rightSubtasks[2].timeSec += 3;
        }
        if (s.id === 11) {
          clone.leftSubtasks[0].timeSec += 1;
          clone.rightSubtasks[0].timeSec += 2;
        }
        return syncStationFromSubtasks(clone);
      }),
  },
  {
    id: 'sync_jit',
    label: 'Flujo Indexado JIT (Buffer 0)',
    description:
      'Línea síncrona sin buffers intermedios: todas las estaciones avanzan juntas al ritmo del cuello de botella.',
    settings: {
      taktTimeSec: 45,
      transferTimeSec: 3.0,
      flowMode: 'synchronous',
      bufferCapacity: 0,
    },
    buildStations: () =>
      BASE_STATIONS.map((s) => ({
        ...s,
        leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
        rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
      })),
  },
  {
    id: 'balanced_kaizen',
    label: 'Línea Balanceada (Subtareas)',
    description:
      'Subtareas habilitadas (L↔R) redistribuidas entre operadores izquierdo y derecho para mejorar simetría.',
    settings: {
      taktTimeSec: 42,
      transferTimeSec: 2.0,
      flowMode: 'buffered',
      bufferCapacity: 1,
    },
    buildStations: () =>
      BASE_STATIONS.map((s) => {
        const clone: StationConfig = {
          ...s,
          leftSubtasks: s.leftSubtasks.map((t) => ({ ...t })),
          rightSubtasks: s.rightSubtasks.map((t) => ({ ...t })),
          leftEfficiency: 1,
          rightEfficiency: 1,
          kaizenBoost: false,
        };
        if (s.id === 5) {
          const idx = clone.leftSubtasks.findIndex((t) => t.canSwitchSide);
          if (idx >= 0) {
            const [moved] = clone.leftSubtasks.splice(idx, 1);
            clone.rightSubtasks.push(moved);
          }
        }
        if (s.id === 11) {
          const idx = clone.leftSubtasks.findIndex((t) => t.canSwitchSide);
          if (idx >= 0) {
            const [moved] = clone.leftSubtasks.splice(idx, 1);
            clone.rightSubtasks.push(moved);
          }
        }
        return syncStationFromSubtasks(clone);
      }),
  },
];
