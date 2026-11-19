/** Preserve native URL methods when a test supplies missing browser APIs. */
export function preserveBlobUrlMethods(): () => void {
  const names = ['createObjectURL', 'revokeObjectURL'] as const;
  const descriptors = names.map((name) => Object.getOwnPropertyDescriptor(URL, name));

  return () => {
    names.forEach((name, index) => {
      const descriptor = descriptors[index];
      if (descriptor) {
        Object.defineProperty(URL, name, descriptor);
      } else {
        Reflect.deleteProperty(URL, name);
      }
    });
  };
}
