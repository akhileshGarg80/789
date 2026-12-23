import { Clock, Heart, RefreshCw, Search, X } from 'lucide-react';
import { FormEvent, RefObject, useEffect, useRef, useState } from 'react';
import { AppView } from '../types/music';

interface TopBarProps {
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchQuery: string;
  onSearchQueryChange: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  suggestions: string[];
  recentSearches: string[];
  onClearRecentSearch: (term: string) => void;
  activeView: AppView;
  onFeedClick: () => void;
  isRefreshingFeed: boolean;
  likedCount: number;
  onLikedClick: () => void;
}

export function TopBar({
  searchInputRef,
  searchQuery,
  onSearchQueryChange,
  onSearchSubmit,
  suggestions,
  recentSearches,
  onClearRecentSearch,
  activeView,
  onFeedClick,
  isRefreshingFeed,
  likedCount,
  onLikedClick,
}: TopBarProps) {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setDropdownOpen(false);
    searchInputRef.current?.blur();
    onSearchSubmit(q);
  };

  const handlePickTerm = (term: string) => {
    onSearchQueryChange(term);
    setDropdownOpen(false);
    searchInputRef.current?.blur();
    onSearchSubmit(term);
  };

  const showSuggestions =
    dropdownOpen &&
    ((searchQuery.trim().length >= 2 && suggestions.length > 0) ||
      (searchQuery.trim().length < 2 && recentSearches.length > 0));

  return (
    <header className="sticky top-0 z-30 h-[62px] shrink-0 bg-[#09090b]/95 backdrop-blur-md border-b border-white/[0.06] px-3 sm:px-5 flex items-center justify-center">
      <div className="w-full max-w-3xl flex items-center gap-2">
        {/* Search Input */}
        <div ref={searchBoxRef} className="relative flex-1 min-w-0">
          <form onSubmit={handleSubmit} className="relative flex items-center">
            <Search
              className="w-4 h-4 text-zinc-400 pointer-events-none absolute left-3.5"
              strokeWidth={2}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onSearchQueryChange(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder="Search songs or artists"
              aria-label="Search YouTube music"
              className="w-full h-11 pl-10 pr-9 rounded-xl bg-[#16161a] hover:bg-[#1c1c22] focus:bg-[#1f1f26] text-[14.5px] text-zinc-100 placeholder:text-zinc-500 border border-white/[0.06] focus:border-white/20 outline-none transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  onSearchQueryChange('');
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="absolute right-2 w-7 h-7 flex items-center justify-center rounded-lg text-zinc-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Suggestions Dropdown */}
          {showSuggestions && (
            <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-50 rounded-xl bg-[#16161b] border border-white/[0.08] shadow-2xl overflow-hidden py-1">
              {searchQuery.trim().length >= 2 ? (
                suggestions.map((term) => (
                  <button
                    key={term}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      handlePickTerm(term);
                    }}
                    className="w-full flex items-center gap-3 px-4 py-2.5 text-left text-[14px] text-zinc-200 hover:bg-white/[0.06] transition-colors cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                    <span className="truncate">{term}</span>
                  </button>
                ))
              ) : (
                recentSearches.map((term) => (
                  <div
                    key={term}
                    className="flex items-center justify-between px-4 py-2 hover:bg-white/[0.06] transition-colors"
                  >
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        handlePickTerm(term);
                      }}
                      className="flex-1 flex items-center gap-3 text-left text-[14px] text-zinc-200 min-w-0 cursor-pointer"
                    >
                      <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" />
                      <span className="truncate">{term}</span>
                    </button>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onClearRecentSearch(term);
                      }}
                      aria-label={`Remove ${term}`}
                      className="ml-2 p-1 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>

        {/* Feed Refresh Icon right beside search bar */}
        <button
          type="button"
          onClick={onFeedClick}
          title={activeView === 'feed' ? 'Load fresh songs' : 'Back to feed'}
          aria-label={activeView === 'feed' ? 'Load fresh songs' : 'Back to feed'}
          className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760] ${
            activeView === 'feed'
              ? 'bg-[#1ed760]/12 text-[#1ed760] border-[#1ed760]/25 hover:bg-[#1ed760]/20'
              : 'bg-[#16161a] text-zinc-300 border-white/[0.06] hover:bg-[#1f1f26] hover:text-white'
          }`}
        >
          <RefreshCw
            className={`w-[18px] h-[18px] ${isRefreshingFeed ? 'animate-spin' : ''}`}
            strokeWidth={2}
          />
        </button>

        {/* Subtle Liked toggle */}
        <button
          type="button"
          onClick={onLikedClick}
          title={likedCount > 0 ? `Liked (${likedCount})` : 'Liked songs'}
          aria-label="Liked songs"
          className={`h-11 w-11 rounded-xl flex items-center justify-center shrink-0 transition-colors cursor-pointer border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1ed760] ${
            activeView === 'liked'
              ? 'bg-white text-zinc-950 border-white'
              : 'bg-[#16161a] text-zinc-300 border-white/[0.06] hover:bg-[#1f1f26] hover:text-white'
          }`}
        >
          <Heart
            className={`w-[18px] h-[18px] ${activeView === 'liked' ? 'fill-zinc-950' : ''}`}
            strokeWidth={2}
          />
        </button>
      </div>
    </header>
  );
}
