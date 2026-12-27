import React, { memo } from 'react';
import SuanxinCPPBlock, { SuanxinCPPBlockProps } from './SuanxinCPPBlock';

export type SuanxinCPPInlineBlockProps = SuanxinCPPBlockProps;

/**
 * suanxinCPP 行内/内联代码块透明代理组件
 */
export const SuanxinCPPInlineBlock: React.FC<SuanxinCPPInlineBlockProps> = memo((props) => {
  return <SuanxinCPPBlock {...props} />;
});

SuanxinCPPInlineBlock.displayName = 'SuanxinCPPInlineBlock';

export default SuanxinCPPInlineBlock;
