import type { ToolEntry } from './run-state';

const HEADER_SUMMARY_MAX = 80;
const BODY_FIELD_MAX = 600;
const OUTPUT_MAX = 1200;
/**
 * Cumulative cap on a tool's full body markdown (input + output + code fences
 * + headers). Even with per-field caps, pathological tools (many input
 * fields + maxed-out output) can stack to multi-KB bodies which, multiplied
 * across panels, push the card past Feishu's per-element size limit. This
 * is the last belt across the whole rendered body string.
 */
const BODY_TOTAL_MAX = 2500;

export function toolHeaderText(tool: ToolEntry): string {
  const icon = tool.status === 'done' ? '✅' : tool.status === 'error' ? '⚠️' : '🔧';
  const action = toolActionLabel(tool.name);
  const summary = summarizeInput(tool.name, tool.input);
  return summary ? `${icon} **${action}** — ${summary}` : `${icon} **${action}**`;
}

export function toolBodyMd(tool: ToolEntry): string {
  const parts: string[] = [];
  const inputMd = renderInput(tool);
  if (inputMd) parts.push(inputMd);

  if (tool.output) {
    const truncated = truncate(tool.output, OUTPUT_MAX);
    if (tool.status === 'error') {
      parts.push(`**错误输出**\n\`\`\`\n${truncated}\n\`\`\``);
    } else if (tool.name === 'Bash') {
      parts.push(renderBashOutput(truncated));
    } else {
      parts.push(`**执行结果**\n\`\`\`\n${truncated}\n\`\`\``);
    }
  } else if (tool.status === 'running') {
    parts.push('_运行中…_');
  }

  const body = parts.join('\n\n');
  if (body.length <= BODY_TOTAL_MAX) return body;
  return `${body.slice(0, BODY_TOTAL_MAX)}…\n\n_（body 已截断,完整内容查 \`/doctor\` 或日志）_`;
}

function summarizeInput(name: string, input: unknown): string {
  if (!input || typeof input !== 'object') return '';
  const rec = input as Record<string, unknown>;
  const pick = (key: string, max = HEADER_SUMMARY_MAX, code = false): string => {
    const v = rec[key];
    if (typeof v !== 'string') return '';
    const oneLine = v.replace(/\s+/g, ' ').trim();
    const out = oneLine.length > max ? `${oneLine.slice(0, max)}…` : oneLine;
    return code ? inlineCode(out) : out;
  };
  switch (name) {
    case 'Bash':
      return pick('command', HEADER_SUMMARY_MAX, true);
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit':
      return inlineCode(shortenPath(pick('file_path')));
    case 'Grep': {
      const pat = pick('pattern', 40);
      const path = pick('path', 30);
      return path ? `${inlineCode(pat)} in ${inlineCode(shortenPath(path))}` : inlineCode(pat);
    }
    case 'Glob':
      return pick('pattern', HEADER_SUMMARY_MAX, true);
    case 'WebFetch':
      return pick('url');
    case 'WebSearch':
      return pick('query', 60, true);
    case 'Agent':
    case 'Task':
      return pick('description') || pick('subagent_type');
    default:
      return pick('command', HEADER_SUMMARY_MAX, true)
        || pick('file_path', HEADER_SUMMARY_MAX, true)
        || pick('path', HEADER_SUMMARY_MAX, true)
        || pick('query', HEADER_SUMMARY_MAX, true);
  }
}

function toolActionLabel(name: string): string {
  switch (name) {
    case 'Bash':
      return '执行命令';
    case 'Read':
      return '读取文件';
    case 'Edit':
    case 'NotebookEdit':
      return '编辑文件';
    case 'Write':
      return '写入文件';
    case 'Grep':
      return '搜索文本';
    case 'Glob':
      return '匹配文件';
    case 'WebFetch':
      return '读取网页';
    case 'WebSearch':
      return '搜索网页';
    case 'Agent':
    case 'Task':
      return '委派 Agent';
    default:
      return `调用工具：${name}`;
  }
}

function renderInput(tool: ToolEntry): string {
  const input = tool.input;
  if (!input || typeof input !== 'object') return '';
  const rec = input as Record<string, unknown>;
  const str = (k: string): string => (typeof rec[k] === 'string' ? rec[k] as string : '');

  switch (tool.name) {
    case 'Bash': {
      const cmd = str('command');
      return cmd ? `**执行命令**\n\`\`\`bash\n${truncate(cmd, BODY_FIELD_MAX)}\n\`\`\`` : '';
    }
    case 'Read':
    case 'Edit':
    case 'Write':
    case 'NotebookEdit': {
      const fp = str('file_path');
      return fp ? `**文件** \`${fp}\`` : '';
    }
    case 'Grep': {
      const lines: string[] = [];
      if (str('pattern')) lines.push(`**关键词** \`${str('pattern')}\``);
      if (str('path')) lines.push(`**路径** \`${str('path')}\``);
      return lines.join('\n');
    }
    case 'WebFetch':
      return str('url') ? `**网址** ${str('url')}` : '';
    case 'WebSearch':
      return str('query') ? `**搜索词** \`${truncate(str('query'), BODY_FIELD_MAX)}\`` : '';
    default:
      return '';
  }
}

function renderBashOutput(out: string): string {
  // Some agents wrap stdout/stderr in xml-like tags; keep simple and just dump.
  return `**执行结果**\n\`\`\`\n${out}\n\`\`\``;
}

function shortenPath(p: string): string {
  return p;
}

function truncate(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

function inlineCode(s: string): string {
  if (!s) return '';
  return `\`${s.replace(/`/g, "'")}\``;
}
