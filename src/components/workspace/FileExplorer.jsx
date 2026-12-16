import React, { useState, useRef } from 'react';
import {
  FileCode,
  Folder,
  FolderOpen,
  Plus,
  Trash2,
  Edit2,
  FilePlus,
  FolderPlus,
  ChevronRight,
  ChevronDown,
  FileText,
  File,
  Upload,
  FolderUp,
  Download,
  FileArchive,
} from 'lucide-react';
import {
  exportToLocalDirectory,
  downloadWorkspaceAsZip,
  readUploadedFiles,
} from '../../utils/localFsUtils';

export function FileExplorer({
  files,
  workspaceName = 'workspace',
  activeFilePath,
  onSelectFile,
  onCreateFile,
  onCreateFolder,
  onRenameFile,
  onDeleteFile,
  onDeleteFolder,
  onImportFiles,
}) {
  const [collapsedFolders, setCollapsedFolders] = useState({});
  const [selectedFolder, setSelectedFolder] = useState('');
  const [createTargetFolder, setCreateTargetFolder] = useState('');
  const [isCreatingFile, setIsCreatingFile] = useState(false);
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [newPathInput, setNewPathInput] = useState('');
  const [renamingPath, setRenamingPath] = useState(null);
  const [renameInput, setRenameInput] = useState('');
  const [fsNotice, setFsNotice] = useState('');

  const fileInputRef = useRef(null);
  const folderInputRef = useRef(null);

  const showNotice = (msg) => {
    setFsNotice(msg);
    setTimeout(() => setFsNotice(''), 3000);
  };

  const handleLocalImport = async (e) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const { importedFiles, skippedCount } = await readUploadedFiles(fileList, selectedFolder);
    e.target.value = '';
    if (importedFiles.length > 0 && onImportFiles) {
      onImportFiles(importedFiles);
      showNotice(
        `Imported ${importedFiles.length} file${importedFiles.length > 1 ? 's' : ''}${
          skippedCount > 0 ? ` (${skippedCount} skipped)` : ''
        }`
      );
    } else if (skippedCount > 0) {
      showNotice('Skipped binary/large/ignored files.');
    }
  };

  const handleSaveToLocalFolder = async () => {
    try {
      const { exportedFiles } = await exportToLocalDirectory(files);
      showNotice(`Saved ${exportedFiles} files to local folder.`);
    } catch (err) {
      if (err?.name === 'AbortError') return;
      if (err?.message === 'UNSUPPORTED_FS_ACCESS') {
        await downloadWorkspaceAsZip(files, workspaceName);
        showNotice('Downloaded workspace ZIP.');
      } else {
        showNotice('Unable to write to local folder.');
      }
    }
  };

  const handleDownloadZip = async () => {
    await downloadWorkspaceAsZip(files, workspaceName);
    showNotice('Downloaded workspace ZIP.');
  };

  const toggleFolder = (folderPath) => {
    setCollapsedFolders((prev) => ({
      ...prev,
      [folderPath]: !prev[folderPath],
    }));
  };

  const getFileIcon = (fileName = '') => {
    const ext = fileName.split('.').pop()?.toLowerCase();
    switch (ext) {
      case 'py':
        return <FileCode className="h-4 w-4 text-sky-400 shrink-0" />;
      case 'js':
      case 'jsx':
        return <FileCode className="h-4 w-4 text-amber-400 shrink-0" />;
      case 'ts':
      case 'tsx':
        return <FileCode className="h-4 w-4 text-blue-400 shrink-0" />;
      case 'cpp':
      case 'c':
      case 'hpp':
      case 'h':
        return <FileCode className="h-4 w-4 text-indigo-400 shrink-0" />;
      case 'java':
        return <FileCode className="h-4 w-4 text-orange-400 shrink-0" />;
      case 'md':
        return <FileText className="h-4 w-4 text-emerald-400 shrink-0" />;
      default:
        return <File className="h-4 w-4 text-muted-foreground shrink-0" />;
    }
  };

  // Build virtual tree structure from flat file paths
  const buildTree = () => {
    const root = { files: [], folders: {} };

    files.forEach((file) => {
      const parts = file.path.split('/');
      const isKeepPlaceholder = file.name === '.keep' || file.path.endsWith('/.keep');
      if (parts.length === 1) {
        if (!isKeepPlaceholder) root.files.push(file);
      } else {
        let currentFolder = root;
        let currentPath = '';

        for (let i = 0; i < parts.length - 1; i++) {
          const folderName = parts[i];
          currentPath = currentPath ? `${currentPath}/${folderName}` : folderName;

          if (!currentFolder.folders[folderName]) {
            currentFolder.folders[folderName] = {
              name: folderName,
              path: currentPath,
              files: [],
              folders: {},
            };
          }
          currentFolder = currentFolder.folders[folderName];
        }
        if (!isKeepPlaceholder) {
          currentFolder.files.push(file);
        }
      }
    });

    return root;
  };

  const tree = buildTree();

  const startCreating = (type, targetFolder = selectedFolder) => {
    setCreateTargetFolder(targetFolder || '');
    setIsCreatingFile(type === 'file');
    setIsCreatingFolder(type === 'folder');
    setNewPathInput('');
    if (targetFolder) {
      setCollapsedFolders((prev) => ({ ...prev, [targetFolder]: false }));
    }
  };

  const handleCreateSubmit = (e) => {
    e.preventDefault();
    const trimmed = newPathInput.trim().replace(/^\/+|\/+$/g, '');
    if (!trimmed) return;

    const fullPath = createTargetFolder && !trimmed.includes('/')
      ? `${createTargetFolder}/${trimmed}`
      : trimmed;

    if (isCreatingFile) {
      onCreateFile(fullPath);
    } else if (isCreatingFolder) {
      if (onCreateFolder) {
        onCreateFolder(fullPath);
      } else {
        onCreateFile(`${fullPath}/.keep`);
      }
      setSelectedFolder(fullPath);
    }

    setNewPathInput('');
    setIsCreatingFile(false);
    setIsCreatingFolder(false);
  };

  const handleRenameSubmit = (e, oldPath) => {
    e.preventDefault();
    const trimmed = renameInput.trim().replace(/^\/+|\/+$/g, '');
    if (trimmed && trimmed !== oldPath) {
      onRenameFile(oldPath, trimmed);
    }
    setRenamingPath(null);
    setRenameInput('');
  };

  const renderFolder = (folder) => {
    const isCollapsed = collapsedFolders[folder.path];
    const isSelected = selectedFolder === folder.path;

    return (
      <div key={folder.path} className="space-y-0.5">
        <div
          onClick={(e) => {
            e.stopPropagation();
            setSelectedFolder(folder.path);
            toggleFolder(folder.path);
          }}
          className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-xs cursor-pointer font-medium select-none group transition-colors ${
            isSelected
              ? 'bg-primary/15 text-primary'
              : 'text-foreground/80 hover:bg-muted/60'
          }`}
        >
          <div className="flex items-center gap-1.5 min-w-0 truncate">
            {isCollapsed ? (
              <ChevronRight className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            )}
            {isCollapsed ? (
              <Folder className="h-4 w-4 text-amber-500 shrink-0" />
            ) : (
              <FolderOpen className="h-4 w-4 text-amber-500 shrink-0" />
            )}
            <span className="truncate">{folder.name}</span>
          </div>

          <div className="hidden group-hover:flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedFolder(folder.path);
                startCreating('file', folder.path);
              }}
              className="p-0.5 hover:text-foreground rounded"
              title={`New File in ${folder.name}`}
            >
              <FilePlus className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setSelectedFolder(folder.path);
                startCreating('folder', folder.path);
              }}
              className="p-0.5 hover:text-foreground rounded"
              title={`New Subfolder in ${folder.name}`}
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </button>
            {onDeleteFolder && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (window.confirm(`Delete folder "${folder.path}" and all files inside it?`)) {
                    if (selectedFolder === folder.path || selectedFolder.startsWith(`${folder.path}/`)) {
                      setSelectedFolder('');
                    }
                    onDeleteFolder(folder.path);
                  }
                }}
                className="p-0.5 hover:text-rose-500 rounded"
                title={`Delete Folder ${folder.name}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {!isCollapsed && (
          <div className="pl-4 border-l border-border/40 ml-3 space-y-0.5">
            {Object.values(folder.folders).map((sub) => renderFolder(sub))}
            {folder.files.map((file) => renderFile(file))}
          </div>
        )}
      </div>
    );
  };

  const renderFile = (file) => {
    const isActive = activeFilePath === file.path;
    const isRenaming = renamingPath === file.path;

    if (isRenaming) {
      return (
        <form
          key={file.path}
          onSubmit={(e) => handleRenameSubmit(e, file.path)}
          className="px-2 py-0.5"
        >
          <input
            autoFocus
            type="text"
            value={renameInput}
            onChange={(e) => setRenameInput(e.target.value)}
            onBlur={() => setRenamingPath(null)}
            className="w-full bg-background border border-primary text-xs px-1.5 py-0.5 rounded text-foreground outline-none"
          />
        </form>
      );
    }

    return (
      <div
        key={file.path}
        onClick={() => onSelectFile(file.path)}
        className={`group flex items-center justify-between gap-2 px-2 py-1 rounded text-xs cursor-pointer select-none transition-colors ${
          isActive
            ? 'bg-primary/15 text-primary font-medium'
            : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'
        }`}
      >
        <div className="flex items-center gap-2 truncate min-w-0">
          {getFileIcon(file.name)}
          <span className="truncate">{file.name}</span>
          {file.isEntry && (
            <span className="text-[9px] font-mono px-1 py-0.2 rounded bg-muted/80 text-muted-foreground">
              entry
            </span>
          )}
        </div>

        {/* Action icons on hover */}
        <div className="hidden group-hover:flex items-center gap-1 opacity-80">
          <button
            onClick={(e) => {
              e.stopPropagation();
              setRenamingPath(file.path);
              setRenameInput(file.path);
            }}
            className="p-1 hover:text-foreground rounded"
            title="Rename"
          >
            <Edit2 className="h-3 w-3" />
          </button>
          {files.length > 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                if (window.confirm(`Delete "${file.path}"?`)) {
                  onDeleteFile(file.path);
                }
              }}
              className="p-1 hover:text-rose-500 rounded"
              title="Delete File"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="w-56 h-full flex flex-col bg-card/40 border-r border-border select-none shrink-0 text-left">
      {/* File Explorer Header */}
      <div className="p-3 border-b border-border flex items-center justify-between">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={() => startCreating('file', selectedFolder)}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title={selectedFolder ? `New File in ${selectedFolder}` : 'New File'}
          >
            <FilePlus className="h-4 w-4" />
          </button>
          <button
            onClick={() => startCreating('folder', selectedFolder)}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors"
            title={selectedFolder ? `New Folder in ${selectedFolder}` : 'New Folder'}
          >
            <FolderPlus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Local PC Import / Export Bar */}
      <div className="px-2.5 py-1.5 border-b border-border/60 bg-muted/20 flex items-center justify-between gap-1">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-muted text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title={selectedFolder ? `Upload files into ${selectedFolder}/` : 'Upload files from PC'}
          >
            <Upload className="h-3 w-3" />
            <span>Files</span>
          </button>
          <button
            type="button"
            onClick={() => folderInputRef.current?.click()}
            className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-muted text-[10px] font-medium text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title={selectedFolder ? `Upload folder into ${selectedFolder}/` : 'Upload folder from PC'}
          >
            <FolderUp className="h-3 w-3" />
            <span>Folder</span>
          </button>
        </div>

        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleSaveToLocalFolder}
            className="flex items-center gap-1 px-1.5 py-1 rounded hover:bg-muted text-[10px] font-medium text-emerald-400 hover:text-emerald-300 transition-colors cursor-pointer"
            title="Save folder structure directly to your PC"
          >
            <Download className="h-3 w-3" />
            <span>Save PC</span>
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            title="Download workspace as .zip"
          >
            <FileArchive className="h-3.5 w-3.5" />
          </button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          multiple
          onChange={handleLocalImport}
          className="hidden"
        />
        <input
          ref={folderInputRef}
          type="file"
          webkitdirectory=""
          directory=""
          multiple
          onChange={handleLocalImport}
          className="hidden"
        />
      </div>

      {fsNotice && (
        <div className="px-3 py-1 bg-emerald-500/10 border-b border-emerald-500/20 text-[10px] text-emerald-400 font-medium truncate">
          {fsNotice}
        </div>
      )}

      {/* Inline Create Input */}
      {(isCreatingFile || isCreatingFolder) && (
        <form onSubmit={handleCreateSubmit} className="p-2 border-b border-border/50 space-y-1">
          {createTargetFolder && (
            <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
              <span className="truncate">In: {createTargetFolder}/</span>
              <button
                type="button"
                onClick={() => setCreateTargetFolder('')}
                className="text-primary hover:underline shrink-0 ml-1"
              >
                root
              </button>
            </div>
          )}
          <input
            autoFocus
            type="text"
            placeholder={isCreatingFile ? 'filename.jsx' : 'foldername'}
            value={newPathInput}
            onChange={(e) => setNewPathInput(e.target.value)}
            onBlur={() => {
              if (!newPathInput.trim()) {
                setIsCreatingFile(false);
                setIsCreatingFolder(false);
              }
            }}
            className="w-full bg-background border border-primary text-xs px-2 py-1 rounded text-foreground outline-none"
          />
        </form>
      )}

      {/* File & Folder Tree */}
      <div
        onClick={() => setSelectedFolder('')}
        className="flex-1 overflow-y-auto p-2 space-y-0.5"
      >
        {Object.values(tree.folders).map((folder) => renderFolder(folder))}
        {tree.files.map((file) => renderFile(file))}
      </div>
    </div>
  );
}
