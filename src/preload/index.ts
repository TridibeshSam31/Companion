import { contextBridge } from 'electron';
import { createCompanionBridgeApi } from './api';

contextBridge.exposeInMainWorld('companionApi', createCompanionBridgeApi());
