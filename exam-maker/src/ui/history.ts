import { useStore } from './store';
export const undo = () => useStore.getState().undo();
export const redo = () => useStore.getState().redo();
