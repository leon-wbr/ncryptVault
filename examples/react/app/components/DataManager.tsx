import {
  ArrowsCounterClockwiseIcon,
  KeyholeIcon,
  LockSimpleIcon,
  LockSimpleOpenIcon,
  NoteBlankIcon,
  PlusIcon,
  WarningIcon,
} from "@phosphor-icons/react";
import React, { useEffect, useState } from "react";
import { useAuth } from "../contexts/AuthContext";
import Button from "./Button";
import Input from "./Input";
import Alert from "./Alert";

interface VaultItem {
  id: string;
  content?: string;
}

interface ConfirmationModalProps {
  isOpen: boolean;
  message: string;
  onConfirm: () => void;
  onCancel: () => void;
}

const ConfirmationModal: React.FC<ConfirmationModalProps> = ({
  isOpen,
  message,
  onConfirm,
  onCancel,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-neutral-900 p-8 shadow-2xl max-w-md w-full border border-gray-200 dark:border-neutral-700">
        <div className="text-center mb-6">
          <div className="w-12 h-12 bg-red-100 dark:bg-red-900 rounded-full flex items-center justify-center mx-auto mb-4">
            <WarningIcon size={24} className="text-red-600 dark:text-white" />
          </div>
          <h3 className="text-xs font-semibold text-gray-900 dark:text-gray-100 mb-1 uppercase">
            Confirm Action
          </h3>
          <p className="text-sm text-gray-600 dark:text-gray-300">{message}</p>
        </div>
        <div className="flex space-x-3">
          <Button onClick={onCancel}>Cancel</Button>
          <Button onClick={onConfirm}>Delete</Button>
        </div>
      </div>
    </div>
  );
};

const DataManager: React.FC = () => {
  const { vaultClient, password, isAuthenticated, user } = useAuth();
  const [items, setItems] = useState<VaultItem[]>([]);
  const [newKey, setNewKey] = useState("");
  const [newData, setNewData] = useState("");
  const [loadingStore, setLoadingStore] = useState(false);
  const [loadingRefresh, setLoadingRefresh] = useState(false);
  const [loadingGet, setLoadingGet] = useState(new Map<string, boolean>());
  const [loadingDelete, setLoadingDelete] = useState(
    new Map<string, boolean>()
  );
  const [decryptedItems, setDecryptedItems] = useState(
    new Map<string, boolean>()
  );
  const [error, setError] = useState<string | null>(null);
  const [expandedItems, setExpandedItems] = useState<Set<string>>(new Set());
  const [confirmationModal, setConfirmationModal] = useState<{
    isOpen: boolean;
    message: string;
    onConfirm: () => void;
  }>({
    isOpen: false,
    message: "",
    onConfirm: () => {},
  });

  // Helper function to detect if content is encrypted (starts with ncryptsec1)
  const isEncryptedContent = (content: string | undefined): boolean => {
    return content ? content.startsWith("ncryptsec1") : false;
  };

  // Load decryption state from localStorage
  const loadDecryptionState = (): Map<string, boolean> => {
    if (!user?.username) return new Map();
    try {
      const stored = localStorage.getItem(`decryptedItems_${user.username}`);
      return stored ? new Map(JSON.parse(stored)) : new Map();
    } catch {
      return new Map();
    }
  };

  // Save decryption state to localStorage
  const saveDecryptionState = (state: Map<string, boolean>) => {
    if (!user?.username) return;
    try {
      localStorage.setItem(
        `decryptedItems_${user.username}`,
        JSON.stringify(Array.from(state.entries()))
      );
    } catch (error) {
      console.warn("Failed to save decryption state:", error);
    }
  };

  const loadItems = async () => {
    if (!vaultClient || !isAuthenticated) return;

    setLoadingRefresh(true);
    setError(null);
    try {
      const response = await vaultClient.list();
      setItems(response.items);
      // Load persisted decryption state
      const persistedState = loadDecryptionState();
      setDecryptedItems(persistedState);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load items");
    } finally {
      setLoadingRefresh(false);
    }
  };

  const handleStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!vaultClient || !password || !newKey.trim() || !newData.trim()) return;

    setLoadingStore(true);
    setError(null);
    try {
      await vaultClient.store(newKey.trim(), newData.trim(), password);
      setNewKey("");
      setNewData("");
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to store data");
      console.error(err);
    } finally {
      setLoadingStore(false);
    }
  };

  const handleGet = async (key: string) => {
    if (!vaultClient || !password) return;

    setLoadingGet((prev) => new Map(prev).set(key, true));
    setError(null);
    try {
      const data = await vaultClient.get(key, password);
      console.log(data);
      if (data) {
        setItems((prev) =>
          prev.map((item) =>
            item.id === key ? { ...item, content: data } : item
          )
        );
        const newDecryptedState = new Map(decryptedItems).set(key, true);
        setDecryptedItems(newDecryptedState);
        saveDecryptionState(newDecryptedState);
        setExpandedItems((prev) => new Set(prev).add(key));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to retrieve data");
    } finally {
      setLoadingGet((prev) => {
        const newMap = new Map(prev);
        newMap.delete(key);
        return newMap;
      });
    }
  };

  const handleDelete = async (key: string) => {
    if (!vaultClient) return;

    const confirmed = await new Promise<boolean>((resolve) => {
      setConfirmationModal({
        isOpen: true,
        message: `Are you sure you want to delete "${key}"?`,
        onConfirm: () => {
          setConfirmationModal({
            isOpen: false,
            message: "",
            onConfirm: () => {},
          });
          resolve(true);
        },
      });
    });

    if (!confirmed) return;

    setLoadingDelete((prev) => new Map(prev).set(key, true));
    setError(null);
    try {
      await vaultClient.delete(key);
      // Remove from decrypted state when deleting
      const newDecryptedState = new Map(decryptedItems);
      newDecryptedState.delete(key);
      setDecryptedItems(newDecryptedState);
      saveDecryptionState(newDecryptedState);
      await loadItems();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete item");
    } finally {
      setLoadingDelete((prev) => {
        const newMap = new Map(prev);
        newMap.delete(key);
        return newMap;
      });
    }
  };

  const closeConfirmationModal = () => {
    setConfirmationModal({ isOpen: false, message: "", onConfirm: () => {} });
  };

  const toggleExpanded = (key: string) => {
    setExpandedItems((prev) => {
      const newSet = new Set(prev);
      if (newSet.has(key)) {
        newSet.delete(key);
      } else {
        newSet.add(key);
      }
      return newSet;
    });
  };

  useEffect(() => {
    if (isAuthenticated) {
      loadItems();
    } else {
      // Clear state when not authenticated
      setDecryptedItems(new Map());
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="text-center p-6">
        <p className="text-gray-600">Please log in to access your vault.</p>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6 space-y-6">
      <ConfirmationModal
        isOpen={confirmationModal.isOpen}
        message={confirmationModal.message}
        onConfirm={confirmationModal.onConfirm}
        onCancel={closeConfirmationModal}
      />

      {error && (
        <Alert className="flex gap-3">
          <svg
            className="w-5 h-5 shrink-0"
            fill="currentColor"
            viewBox="0 0 20 20"
          >
            <path
              fillRule="evenodd"
              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
              clipRule="evenodd"
            />
          </svg>
          {error}
        </Alert>
      )}

      {/* Store Form */}
      <div className="border p-8">
        <div className="flex items-center mb-6">
          <div className="w-10 h-10 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center mr-4">
            <PlusIcon
              size={24}
              className="text-neutral-700 dark:text-neutral-300"
            />
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            Store New Data
          </h3>
        </div>
        <form onSubmit={handleStore} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <Input
              label="Key"
              id="key"
              type="text"
              value={newKey}
              onChange={setNewKey}
              placeholder="Enter a unique key"
              required
              disabled={loadingStore}
            />
            <div className="md:col-span-2">
              <label
                htmlFor="data"
                className="block text-xs text-gray-700 dark:text-gray-400 mb-2 uppercase"
              >
                Data
              </label>
              <textarea
                id="data"
                value={newData}
                onChange={(e) => setNewData(e.target.value)}
                className="w-full text-sm px-3 py-2 border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-gray-500 focus:border-transparent transition-all duration-200 outline-none"
                placeholder="Enter the data to store"
                rows={4}
                required
                disabled={loadingStore}
                style={{ borderRadius: 0 }}
              />
            </div>
          </div>
          <Button
            type="submit"
            disabled={loadingStore || !newKey.trim() || !newData.trim()}
            className="w-full bg-neutral-700 dark:bg-neutral-800 hover:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-50 dark:text-neutral-100 font-semibold py-3 px-6 transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-neutral-500 focus:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed shadow"
            style={{ borderRadius: 0 }}
            loading={loadingStore}
            loadingText="Storing data..."
          >
            <div className="flex items-center justify-center">
              <PlusIcon size={16} className="mr-2" />
              Store Data
            </div>
          </Button>
        </form>
      </div>

      {/* Items List */}
      <div className="border p-8 mb-8">
        <div className="flex items-center mb-6">
          <div className="w-10 h-10 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center mr-4">
            <KeyholeIcon
              size={24}
              className="text-neutral-700 dark:text-neutral-300"
            />
          </div>
          <h3 className="text-xl font-semibold text-neutral-900 dark:text-neutral-100">
            Stored Items
          </h3>
          <div className="ml-auto">
            <Button
              onClick={loadItems}
              disabled={loadingRefresh}
              loading={loadingRefresh}
              loadingText="Loading..."
              type="button"
            >
              <div className="flex items-center">
                <ArrowsCounterClockwiseIcon size={16} className="mr-2" />
                Refresh
              </div>
            </Button>
          </div>
        </div>

        {items.length === 0 ? (
          <div className="text-center py-12">
            <div className="w-16 h-16 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center mx-auto mb-4">
              <NoteBlankIcon
                size={24}
                className="text-neutral-700 dark:text-neutral-300"
              />
            </div>
            <h4 className="font-medium uppercase mb-2">No items stored yet</h4>
            <p className="text-gray-500 uppercase text-xs">
              Start by adding your first encrypted data item above.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {items.map((item) => (
              <div
                key={item.id}
                className="border p-6 hover:shadow-md transition-shadow duration-200"
              >
                <div className="flex justify-between items-center">
                  <div className="flex items-center">
                    <div className="w-8 h-8 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center mr-3">
                      {decryptedItems.get(item.id) &&
                      !isEncryptedContent(item.content) ? (
                        <LockSimpleOpenIcon
                          size={16}
                          className="text-neutral-700 dark:text-neutral-300"
                        />
                      ) : (
                        <LockSimpleIcon
                          size={16}
                          className="text-neutral-700 dark:text-neutral-300"
                        />
                      )}
                    </div>
                    <h4 className="font-semibold">{item.id}</h4>
                  </div>
                  <div className="flex space-x-2">
                    <Button
                      onClick={() => handleGet(item.id)}
                      disabled={loadingGet.get(item.id) || loadingRefresh}
                      loading={loadingGet.get(item.id)}
                      loadingText="Retrieving..."
                    >
                      Get
                    </Button>
                    <Button onClick={() => toggleExpanded(item.id)}>
                      {expandedItems.has(item.id) ? "Hide" : "Show"}
                    </Button>
                    <Button
                      onClick={() => handleDelete(item.id)}
                      disabled={loadingDelete.get(item.id) || loadingRefresh}
                      loading={loadingDelete.get(item.id)}
                      loadingText="Deleting..."
                    >
                      Delete
                    </Button>
                  </div>
                </div>
                {expandedItems.has(item.id) && (
                  <div className="mt-4 p-4 border">
                    <div className="flex items-center mb-2">
                      <svg
                        className="w-4 h-4 text-gray-500 mr-2"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24"
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth={2}
                          d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                        />
                      </svg>
                      <span className="text-sm font-medium text-gray-400">
                        {decryptedItems.get(item.id) &&
                        !isEncryptedContent(item.content)
                          ? "Decrypted Content"
                          : "Encrypted Content"}
                      </span>
                    </div>
                    <pre className="text-sm whitespace-pre-wrap wrap-break-word font-mono p-3">
                      {loadingGet.get(item.id) ? "Decrypting..." : item.content}
                    </pre>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default DataManager;
