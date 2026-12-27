declare module '*.css' {
  const content: Record<string, string>;
  export default content;
}

declare module 'react-intersection-observer' {
  import React from 'react';
  export function useInView(options?: any): {
    ref: (node?: Element | null) => void;
    inView: boolean;
    entry?: IntersectionObserverEntry;
  };
}

declare module 'react-syntax-highlighter' {
  import React from 'react';
  export const Prism: React.FC<any>;
}
