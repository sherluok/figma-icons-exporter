import { Observable, type Observer, Subject, Subscription } from 'rxjs';

type RequestMessage = {
  id: number;
  type: 'request';
  method: string;
  params: unknown[];
};

type ResponseMessage = {
  id: number;
  type: 'response';
  method: string;
  success: boolean;
  body: unknown;
};

type SubscribeMessage = {
  id: number;
  type: 'subscribe';
  method: string;
  params: unknown[];
};

type UnsubscribeMessage = {
  id: number;
  type: 'unsubscribe';
  method: string;
};

type ObserverNextMessage = {
  id: number;
  type: 'observer.next';
  method: string;
  body: unknown;
};

type ObserverErrorMessage = {
  id: number;
  type: 'observer.error';
  method: string;
  body: unknown;
};

type ObserverCompleteMessage = {
  id: number;
  type: 'observer.complete';
  method: string;
};

export type ProtocolMessage =
  | RequestMessage
  | ResponseMessage
  | SubscribeMessage
  | UnsubscribeMessage
  | ObserverNextMessage
  | ObserverErrorMessage
  | ObserverCompleteMessage;

export type ProtocolTunnel<Encoded> = {
  encode(message: ProtocolMessage): Encoded;
  decode(encoded: Encoded): unknown;
  listen(): Observable<Encoded>;
  send(encoded: Encoded): void;
};

type PromiseResolvers<T> = {
  promise: Promise<T>;
  resolve(value: T | PromiseLike<T>): void;
  reject(reason?: unknown): void;
};

type UnknownRecord = Record<string, unknown>;

function createPromiseResolvers<T>(): PromiseResolvers<T> {
  let resolvePromise!: (value: T | PromiseLike<T>) => void;
  let rejectPromise!: (reason?: unknown) => void;

  const promise = new Promise<T>((resolve, reject) => {
    resolvePromise = resolve;
    rejectPromise = reject;
  });

  return {
    promise,
    resolve: resolvePromise,
    reject: rejectPromise,
  };
}

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null;
}

function isRequestId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isMessageBase(value: unknown): value is UnknownRecord & { id: number; type: string; method: string } {
  return isRecord(value) && isRequestId(value.id) && typeof value.type === 'string' && typeof value.method === 'string';
}

function parseProtocolMessage(value: unknown): ProtocolMessage | undefined {
  if (!isMessageBase(value)) {
    return undefined;
  }

  switch (value.type) {
    case 'request':
    case 'subscribe':
      if (!Array.isArray(value.params)) {
        return undefined;
      }
      return {
        id: value.id,
        type: value.type,
        method: value.method,
        params: value.params,
      };
    case 'response':
      if (typeof value.success !== 'boolean' || !('body' in value)) {
        return undefined;
      }
      return {
        id: value.id,
        type: 'response',
        method: value.method,
        success: value.success,
        body: value.body,
      };
    case 'unsubscribe':
      return {
        id: value.id,
        type: 'unsubscribe',
        method: value.method,
      };
    case 'observer.next':
      if (!('body' in value)) {
        return undefined;
      }
      return {
        id: value.id,
        type: 'observer.next',
        method: value.method,
        body: value.body,
      };
    case 'observer.error':
      if (!('body' in value)) {
        return undefined;
      }
      return {
        id: value.id,
        type: 'observer.error',
        method: value.method,
        body: value.body,
      };
    case 'observer.complete':
      return {
        id: value.id,
        type: 'observer.complete',
        method: value.method,
      };
    default:
      return undefined;
  }
}

export function openTunnel<T>(options: ProtocolTunnel<T>) {
  const input = {
    requestMessage: new Subject<RequestMessage>(),
    responseMessage: new Subject<ResponseMessage>(),
    subscribeMessage: new Subject<SubscribeMessage>(),
    unsubscribeMessage: new Subject<UnsubscribeMessage>(),
    observerNextMessage: new Subject<ObserverNextMessage>(),
    observerErrorMessage: new Subject<ObserverErrorMessage>(),
    observerCompleteMessage: new Subject<ObserverCompleteMessage>(),
  };

  const output = {
    requestMessage: new Subject<RequestMessage>(),
    responseMessage: new Subject<ResponseMessage>(),
    subscribeMessage: new Subject<SubscribeMessage>(),
    unsubscribeMessage: new Subject<UnsubscribeMessage>(),
    observerNextMessage: new Subject<ObserverNextMessage>(),
    observerErrorMessage: new Subject<ObserverErrorMessage>(),
    observerCompleteMessage: new Subject<ObserverCompleteMessage>(),
  };

  const requestPromiseResolvers = new Map<number, PromiseResolvers<unknown>>();
  const subscribeSubscriptions = new Map<number, Subscription>();
  const observers = new Map<number, Observer<unknown>>();

  const subscriptions = [
    options.listen().subscribe((encodedData) => {
      const decodedData = options.decode(encodedData);
      const protocolMessage = parseProtocolMessage(decodedData);
      if (!protocolMessage) {
        console.error('Invalid RPC message received:', decodedData);
        return;
      }

      switch (protocolMessage.type) {
        case 'request':
          input.requestMessage.next(protocolMessage);
          break;
        case 'response':
          input.responseMessage.next(protocolMessage);
          break;
        case 'subscribe':
          input.subscribeMessage.next(protocolMessage);
          break;
        case 'unsubscribe':
          input.unsubscribeMessage.next(protocolMessage);
          break;
        case 'observer.next':
          input.observerNextMessage.next(protocolMessage);
          break;
        case 'observer.error':
          input.observerErrorMessage.next(protocolMessage);
          break;
        case 'observer.complete':
          input.observerCompleteMessage.next(protocolMessage);
          break;
      }
    }),
    output.requestMessage.subscribe((message) => options.send(options.encode(message))),
    output.responseMessage.subscribe((message) => options.send(options.encode(message))),
    output.subscribeMessage.subscribe((message) => options.send(options.encode(message))),
    output.unsubscribeMessage.subscribe((message) => options.send(options.encode(message))),
    output.observerNextMessage.subscribe((message) => options.send(options.encode(message))),
    output.observerErrorMessage.subscribe((message) => options.send(options.encode(message))),
    output.observerCompleteMessage.subscribe((message) => options.send(options.encode(message))),
    input.responseMessage.subscribe((message) => {
      const resolvers = requestPromiseResolvers.get(message.id);
      if (!resolvers) {
        throw message;
      }
      if (message.success) {
        resolvers.resolve(message.body);
      } else {
        resolvers.reject(message.body);
      }
      requestPromiseResolvers.delete(message.id);
    }),
    input.unsubscribeMessage.subscribe((message) => {
      const subscription = subscribeSubscriptions.get(message.id);
      if (!subscription) {
        throw message;
      }
      subscription.unsubscribe();
      subscribeSubscriptions.delete(message.id);
    }),
    input.observerNextMessage.subscribe((message) => {
      const observer = observers.get(message.id);
      if (!observer) {
        throw message;
      }
      observer.next(message.body);
    }),
    input.observerErrorMessage.subscribe((message) => {
      const observer = observers.get(message.id);
      if (!observer) {
        throw message;
      }
      observer.error(message.body);
    }),
    input.observerCompleteMessage.subscribe((message) => {
      const observer = observers.get(message.id);
      if (!observer) {
        throw message;
      }
      observer.complete();
    }),
  ];

  let autoIncreamentRequestId = 0;

  return {
    close(): void {
      subscriptions.forEach((subscription) => subscription.unsubscribe());
    },
    serve<S extends object = object>(service: S): void {
      subscriptions.push(
        input.requestMessage.subscribe((message) => {
          const method = Reflect.get(service, message.method);
          if (typeof method !== 'function') {
            throw method;
          }
          const returnValue = Reflect.apply(method, service, message.params);
          if (!(returnValue instanceof Promise)) {
            throw returnValue;
          }
          returnValue.then((value) => {
            output.responseMessage.next({
              id: message.id,
              type: 'response',
              method: message.method,
              success: true,
              body: value,
            });
          }).catch((error: unknown) => {
            output.responseMessage.next({
              id: message.id,
              type: 'response',
              method: message.method,
              success: false,
              body: error,
            });
          });
        }),
        input.subscribeMessage.subscribe((message) => {
          const method = Reflect.get(service, message.method);
          if (typeof method !== 'function') {
            throw method;
          }
          const returnValue = Reflect.apply(method, service, message.params);
          if (!(returnValue instanceof Observable)) {
            throw returnValue;
          }
          const subscription = returnValue.subscribe({
            next(value) {
              options.send(options.encode({
                id: message.id,
                type: 'observer.next',
                method: message.method,
                body: value,
              }));
            },
            error(error) {
              options.send(options.encode({
                id: message.id,
                type: 'observer.error',
                method: message.method,
                body: error,
              }));
            },
            complete() {
              options.send(options.encode({
                id: message.id,
                type: 'observer.complete',
                method: message.method,
              }));
            },
          });
          subscribeSubscriptions.set(message.id, subscription);
        }),
      );
    },
    proxy<S extends object>(): S {
      return new Proxy({} as S, {
        get(_target, propertyKey) {
          if (typeof propertyKey !== 'string') {
            throw propertyKey;
          }

          const method = propertyKey;
          return (...args: unknown[]) => {
            class ObservablePromise extends Observable<unknown> implements Promise<unknown> {
              private resolvers?: PromiseResolvers<unknown>;

              constructor() {
                super((observer) => {
                  const requestId = ++autoIncreamentRequestId;
                  observers.set(requestId, observer);
                  output.subscribeMessage.next({
                    id: requestId,
                    type: 'subscribe',
                    method,
                    params: args,
                  });
                  return () => {
                    observers.delete(requestId);
                    output.unsubscribeMessage.next({
                      id: requestId,
                      type: 'unsubscribe',
                      method,
                    });
                  };
                });
              }

              get [Symbol.toStringTag](): string {
                return 'Observable+Promise';
              }

              private get promise(): Promise<unknown> {
                if (!this.resolvers) {
                  const requestId = ++autoIncreamentRequestId;
                  this.resolvers = createPromiseResolvers();
                  requestPromiseResolvers.set(requestId, this.resolvers);
                  console.log('[RPC Promise Request] %d %s()', requestId, method, args);
                  options.send(options.encode({
                    id: requestId,
                    type: 'request',
                    method,
                    params: args,
                  }));
                }

                return this.resolvers.promise;
              }

              then<TResult1 = unknown, TResult2 = never>(
                onfulfilled?: ((value: unknown) => TResult1 | PromiseLike<TResult1>) | null,
                onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
              ): Promise<TResult1 | TResult2> {
                return this.promise.then(onfulfilled, onrejected);
              }

              catch<TResult = never>(
                onrejected?: ((reason: unknown) => TResult | PromiseLike<TResult>) | null,
              ): Promise<unknown | TResult> {
                return this.promise.catch(onrejected);
              }

              finally(onfinally?: (() => void) | null): Promise<unknown> {
                return this.promise.finally(onfinally ?? undefined);
              }
            }

            return new ObservablePromise();
          };
        },
      });
    },
  };
}
