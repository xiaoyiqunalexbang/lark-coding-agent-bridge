import type { Block, FooterStatus, RunState, ToolEntry } from './run-state';
import { toolHeaderText } from './tool-render';

/**
 * Render `RunState` as plain markdown text — used by markdown/text fallback
 * modes when the bridge is not rendering the full interactive card.
 *
 * Differences vs `renderCard`:
 *   - No collapsible panels, no buttons (markdown messages have neither)
 *   - Tool calls collapse to a single short line each (no body)
 *   - No reasoning / thinking output (no place to fold it; would be noise)
 *   - Running progress is appended under the status title
 */
export function renderText(state: RunState): string {
  const parts: string[] = [statusTitle(state)];

  const progress = progressLine(state.footer);
  if (progress) parts.push(progress);

  for (const block of state.blocks) {
    const piece = renderBlock(block);
    if (piece) parts.push(piece);
  }

  if (state.terminal === 'idle_timeout') {
    const mins = state.idleTimeoutMinutes ?? 0;
    parts.push(`_⏱ ${mins} 分钟无响应,已自动终止_`);
  } else if (state.terminal === 'error' && state.errorMsg) {
    parts.push(`⚠️ agent 失败: ${state.errorMsg}`);
  }

  return parts.join('\n\n');
}

function statusTitle(state: RunState): string {
  switch (state.terminal) {
    case 'running':
      return '🔄 **正在处理｜Agent 回复**';
    case 'done':
      return '✅ **已完成｜Agent 回复**';
    case 'interrupted':
      return '⚠️ **已中断｜Agent 回复**';
    case 'idle_timeout':
      return '⚠️ **已终止｜Agent 回复**';
    case 'error':
      return '⚠️ **执行失败｜Agent 回复**';
    default:
      return '🔄 **正在处理｜Agent 回复**';
  }
}

function progressLine(status: FooterStatus): string {
  if (status === 'thinking') return '_当前步骤：正在思考…_';
  if (status === 'tool_running') return '_当前步骤：正在调用工具…_';
  if (status === 'streaming') return '_当前步骤：正在输出…_';
  return '';
}

function renderBlock(block: Block): string {
  if (block.kind === 'text') {
    return block.content.trim();
  }
  return toolLine(block.tool);
}

/**
 * One-line summary for a tool call:
 *   `> ⏳ **Bash** — git status`
 *   `> ✅ **Read** — ~/code/foo.ts`
 * Reuses `toolHeaderText` so the format matches the card mode header.
 */
function toolLine(tool: ToolEntry): string {
  return `> ${toolHeaderText(tool)}`;
}
