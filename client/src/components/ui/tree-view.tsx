"use client";

import { useState } from "react";
import { ChevronRight, Folder, FolderOpen, MoreHorizontal } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { cn } from "cn";

export interface TreeNode {
  id: string;
  label: string;
  children?: TreeNode[];
}

export interface TreeViewProps {
  nodes: TreeNode[];
  selectedId?: string | null;
  onSelect?: (node: TreeNode) => void;
  /** Flattened list of valid drop targets — supplying this + onMove adds a per-node "Move to…" action (used instead of native drag-and-drop). */
  moveTargets?: TreeNode[];
  onMove?: (node: TreeNode, targetId: string) => void;
  defaultExpandedIds?: string[];
}

export default function TreeView({
  nodes,
  selectedId,
  onSelect,
  moveTargets,
  onMove,
  defaultExpandedIds = [],
}: TreeViewProps) {
  const [expanded, setExpanded] = useState<Set<string>>(
    new Set(defaultExpandedIds),
  );

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function renderNode(node: TreeNode, depth: number) {
    const hasChildren = !!node.children?.length;
    const isExpanded = expanded.has(node.id);
    const isSelected = selectedId === node.id;

    return (
      <div key={node.id}>
        <div
          className={cn(
            "group flex items-center gap-1 rounded-md py-1 pr-1 text-sm transition-colors hover:bg-muted",
            isSelected && "bg-accent text-accent-foreground",
          )}
          style={{ paddingLeft: `${depth * 16 + 4}px` }}
        >
          <button
            type="button"
            onClick={() => hasChildren && toggle(node.id)}
            className={cn(
              "flex h-5 w-5 shrink-0 items-center justify-center text-muted-foreground",
              !hasChildren && "invisible",
            )}
            aria-label={isExpanded ? "Collapse" : "Expand"}
          >
            <ChevronRight
              size={14}
              className={cn("transition-transform", isExpanded && "rotate-90")}
            />
          </button>
          <button
            type="button"
            onClick={() => onSelect?.(node)}
            className="flex min-w-0 flex-1 items-center gap-1.5 truncate text-left"
          >
            {hasChildren ? (
              isExpanded ? (
                <FolderOpen size={14} className="shrink-0 text-steel-blue dark:text-sky-accent" />
              ) : (
                <Folder size={14} className="shrink-0 text-steel-blue dark:text-sky-accent" />
              )
            ) : (
              <span className="w-3.5 shrink-0" />
            )}
            <span className="truncate">{node.label}</span>
          </button>
          {moveTargets && onMove && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-xs"
                  className="opacity-0 group-hover:opacity-100"
                  aria-label="Move"
                >
                  <MoreHorizontal size={14} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {moveTargets
                  .filter((t) => t.id !== node.id)
                  .map((target) => (
                    <DropdownMenuItem
                      key={target.id}
                      onClick={() => onMove(node, target.id)}
                    >
                      Move to {target.label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {hasChildren && isExpanded && (
          <div>{node.children!.map((child) => renderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  return <div className="flex flex-col gap-0.5">{nodes.map((n) => renderNode(n, 0))}</div>;
}
