import {
  Menu,
  Tray,
  nativeImage,
  type MenuItemConstructorOptions,
  type NativeImage,
} from 'electron';

export interface TrayActions {
  openDashboard: () => void;
  showPet: () => void;
  hidePet: () => void;
  openSettings: () => void;
  quit: () => void;
}

export interface TrayDependencies {
  TrayCtor?: typeof Tray;
  MenuApi?: Pick<typeof Menu, 'buildFromTemplate'>;
  nativeImageApi?: Pick<typeof nativeImage, 'createFromBitmap'>;
}

/**
 * Generates a crisp 16x16 RGBA bitmap for the Windows system tray icon:
 * dark charcoal rounded tile with a warm orange cat-ear silhouette.
 */
export function createCompanionTrayIcon(
  nativeImageApi: Pick<typeof nativeImage, 'createFromBitmap'> = nativeImage
): NativeImage {
  const size = 16;
  const buffer = Buffer.alloc(size * size * 4, 0);

  const setPixel = (x: number, y: number, r: number, g: number, b: number, a = 255) => {
    if (x < 0 || x >= size || y < 0 || y >= size) return;
    const idx = (y * size + x) * 4;
    buffer[idx] = r;
    buffer[idx + 1] = g;
    buffer[idx + 2] = b;
    buffer[idx + 3] = a;
  };

  // Rounded dark background tile (#161922)
  for (let y = 1; y < 15; y++) {
    for (let x = 1; x < 15; x++) {
      const isCorner =
        (x === 1 || x === 14) && (y === 1 || y === 14);
      if (!isCorner) {
        setPixel(x, y, 22, 25, 34, 255);
      }
    }
  }

  // Orange cat ears (#f97316)
  const earPixels: Array<[number, number]> = [
    [4, 4], [4, 5], [5, 5],
    [11, 4], [11, 5], [10, 5],
  ];
  for (const [x, y] of earPixels) {
    setPixel(x, y, 249, 115, 22, 255);
  }

  // Orange cat head (#fb923c / #f97316)
  for (let y = 6; y <= 11; y++) {
    for (let x = 4; x <= 11; x++) {
      const edge = x === 4 || x === 11 || y === 11;
      setPixel(x, y, edge ? 234 : 251, edge ? 88 : 146, edge ? 12 : 60, 255);
    }
  }

  // Cat eyes (#111319)
  setPixel(6, 8, 17, 19, 25, 255);
  setPixel(9, 8, 17, 19, 25, 255);
  // Nose highlight (#fed7aa)
  setPixel(7, 10, 254, 215, 170, 255);
  setPixel(8, 10, 254, 215, 170, 255);

  return nativeImageApi.createFromBitmap(buffer, { width: size, height: size });
}

export function buildTrayMenuTemplate(
  actions: TrayActions,
  petVisible: boolean
): MenuItemConstructorOptions[] {
  return [
    {
      label: 'Open Dashboard',
      click: () => actions.openDashboard(),
    },
    { type: 'separator' },
    {
      label: 'Show Pet',
      enabled: !petVisible,
      click: () => actions.showPet(),
    },
    {
      label: 'Hide Pet',
      enabled: petVisible,
      click: () => actions.hidePet(),
    },
    { type: 'separator' },
    {
      label: 'Settings',
      click: () => actions.openSettings(),
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => actions.quit(),
    },
  ];
}

export class TrayManager {
  private tray: Tray | null = null;
  private readonly actions: TrayActions;
  private readonly deps: TrayDependencies;

  constructor(actions: TrayActions, deps: TrayDependencies = {}) {
    this.actions = actions;
    this.deps = deps;
  }

  public init(petVisible: boolean): Tray {
    if (this.tray && !this.tray.isDestroyed()) {
      this.refresh(petVisible);
      return this.tray;
    }

    const TrayCtor = this.deps.TrayCtor ?? Tray;
    const icon = createCompanionTrayIcon(this.deps.nativeImageApi);
    const tray = new TrayCtor(icon);
    tray.setToolTip('COMPANION — Desktop Pet & Productivity');
    tray.on('click', () => {
      this.actions.openDashboard();
    });

    this.tray = tray;
    this.refresh(petVisible);
    return tray;
  }

  public refresh(petVisible: boolean): void {
    if (!this.tray || this.tray.isDestroyed()) {
      return;
    }
    const MenuApi = this.deps.MenuApi ?? Menu;
    const template = buildTrayMenuTemplate(this.actions, petVisible);
    this.tray.setContextMenu(MenuApi.buildFromTemplate(template));
  }

  public destroy(): void {
    if (this.tray && !this.tray.isDestroyed()) {
      this.tray.destroy();
    }
    this.tray = null;
  }
}
