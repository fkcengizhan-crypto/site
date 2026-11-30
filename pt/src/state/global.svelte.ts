class UiState {
  addAssetOpen = $state(false);
  portfolioSheetOpen = $state(false);

  openAddAsset(): void {
    this.addAssetOpen = true;
  }

  closeAddAsset(): void {
    this.addAssetOpen = false;
  }
}

export const ui = new UiState();
