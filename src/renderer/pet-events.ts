/**
 * Ultra-thin synchronous typed event bus for renderer interaction edges.
 *
 * Keeps `renderer.ts` decoupled from downstream reaction modules without introducing
 * async queues, run scopes, or extra scheduling layers.
 */

export interface PetEventMap {
  feedComplete: { dragKind?: 'text' | 'image' };
  feedRejected: { reason: string };
  /** Drag hover ended by moving the dragged content away (not a drop or programmatic clear). */
  dragHoverLeave: Record<string, never>;
  petDragStart: Record<string, never>;
  wake: Record<string, never>;
  levelUp: { level: number };
  idleTick: Record<string, never>;
}

export type PetEventType = keyof PetEventMap;
export type PetEventHandler<K extends PetEventType> = (payload: PetEventMap[K]) => void;

export class PetEventBus {
  private readonly listeners = new Map<PetEventType, Set<PetEventHandler<never>>>();

  on<K extends PetEventType>(type: K, handler: PetEventHandler<K>): () => void {
    let bucket = this.listeners.get(type);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(type, bucket);
    }
    bucket.add(handler as PetEventHandler<never>);
    return () => {
      bucket?.delete(handler as PetEventHandler<never>);
    };
  }

  emit<K extends PetEventType>(type: K, payload: PetEventMap[K]): void {
    const bucket = this.listeners.get(type);
    if (!bucket || bucket.size === 0) return;
    for (const handler of [...bucket]) {
      (handler as PetEventHandler<K>)(payload);
    }
  }

  clear(): void {
    this.listeners.clear();
  }
}
