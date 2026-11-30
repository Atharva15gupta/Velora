import { EMBED_CONFIG } from './config';
import { closeIcon, getLogoIcon } from './icons';

(function() {
  let iframe: HTMLIFrameElement | null = null;
  let container: HTMLDivElement | null = null;
  let button: HTMLButtonElement | null = null;
  let isOpen = false;
  
  // Get configuration from script tag
  let workspaceId: string | null = null;
  let position: 'bottom-right' | 'bottom-left' = EMBED_CONFIG.DEFAULT_POSITION;
  let themeColor = '#406AAF';
  const logoIcon = getLogoIcon(EMBED_CONFIG.WIDGET_URL);
  
  // Try to get the current script
  const currentScript = document.currentScript as HTMLScriptElement;
  if (currentScript) {
    workspaceId = currentScript.getAttribute('data-workspace-id');
    position = (currentScript.getAttribute('data-position') as 'bottom-right' | 'bottom-left') || EMBED_CONFIG.DEFAULT_POSITION;
    themeColor = currentScript.getAttribute('data-theme-color') || themeColor;
  } else {
    // Fallback: find script tag by src
    const scripts = document.querySelectorAll('script[src*="embed"]');
    const embedScript = Array.from(scripts).find(script => 
      script.hasAttribute('data-workspace-id')
    ) as HTMLScriptElement;
    
    if (embedScript) {
      workspaceId = embedScript.getAttribute('data-workspace-id');
      position = (embedScript.getAttribute('data-position') as 'bottom-right' | 'bottom-left') || EMBED_CONFIG.DEFAULT_POSITION;
      themeColor = embedScript.getAttribute('data-theme-color') || themeColor;
    }
  }
  
  // Exit if no workspace ID
  if (!workspaceId) {
    console.error('Velora Widget: data-workspace-id attribute is required');
    return;
  }
  
  function init() {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', render);
    } else {
      render();
    }
  }
  
  function render() {
    // Create floating action button
    button = document.createElement('button');
    button.id = 'velora-widget-button';
    button.innerHTML = logoIcon;
    button.style.cssText = `
      position: fixed;
      ${position === 'bottom-right' ? 'right: 20px;' : 'left: 20px;'}
      bottom: 20px;
      width: 60px;
      height: 60px;
      border-radius: 50%;
      background: ${themeColor};
      color: white;
      border: none;
      cursor: pointer;
      z-index: 999999;
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow: 0 4px 24px ${themeColor}59;
      transition: all 0.2s ease, background 0.3s ease, box-shadow 0.3s ease;
    `;
    
    button.addEventListener('click', toggleWidget);
    button.addEventListener('mouseenter', () => {
      if (button) button.style.transform = 'scale(1.05)';
    });
    button.addEventListener('mouseleave', () => {
      if (button) button.style.transform = 'scale(1)';
    });
    
    document.body.appendChild(button);
    
    // Create container (hidden by default)
    container = document.createElement('div');
    container.id = 'velora-widget-container';
    container.style.cssText = `
      position: fixed;
      ${position === 'bottom-right' ? 'right: 20px;' : 'left: 20px;'}
      bottom: 90px;
      width: 410px;
      height: 730px;
      max-width: calc(100vw - 40px);
      max-height: calc(100vh - 110px);
      z-index: 999998;
      border-radius: 24px;
      overflow: hidden;
      box-shadow: 0 4px 24px rgba(0, 0, 0, 0.15);
      display: none;
      opacity: 0;
      transform: translateY(10px);
      transition: all 0.3s ease;
    `;
    
    // Create iframe
    iframe = document.createElement('iframe');
    iframe.src = buildWidgetUrl();
    iframe.style.cssText = `
      width: 100%;
      height: 100%;
      border: none;
    `;
    // Add permissions for microphone and clipboard
    iframe.allow = 'microphone; clipboard-read; clipboard-write';
    
    container.appendChild(iframe);
    document.body.appendChild(container);
    
    // Handle messages from widget
    window.addEventListener('message', handleMessage);
  }
  
  function buildWidgetUrl(): string {
    const params = new URLSearchParams();
    params.append('workspaceId', workspaceId!);
    // The iframe can't see the host page's URL, so pass it along (shown to
    // agents as the customer's current page).
    params.append('pageUrl', window.location.href.slice(0, 1000));
    return `${EMBED_CONFIG.WIDGET_URL}?${params.toString()}`;
  }
  
  function handleMessage(event: MessageEvent) {
    if (event.origin !== new URL(EMBED_CONFIG.WIDGET_URL).origin) return;
    
    const { type, payload } = event.data;
    
    switch (type) {
      case 'close':
        hide();
        break;
      case 'resize':
        if (payload.height && container) {
          container.style.height = `${payload.height}px`;
        }
        break;
      case 'theme_update':
        if (payload.color) {
          themeColor = payload.color;
          if (button) {
            button.style.background = themeColor;
            button.style.boxShadow = `0 4px 24px ${themeColor}59`;
          }
        }
        break;
    }
  }
  
  function toggleWidget() {
    if (isOpen) {
      hide();
    } else {
      show();
    }
  }
  
  function show() {
    if (container && button) {
      isOpen = true;
      container.style.display = 'block';
      // Trigger animation
      setTimeout(() => {
        if (container) {
          container.style.opacity = '1';
          container.style.transform = 'translateY(0)';
        }
      }, 10);
      // Change button icon to close
      button.innerHTML = closeIcon;
    }
  }
  
  function hide() {
    if (container && button) {
      isOpen = false;
      container.style.opacity = '0';
      container.style.transform = 'translateY(10px)';
      // Hide after animation
      setTimeout(() => {
        if (container) container.style.display = 'none';
      }, 300);
      // Change button icon back to chat
      button.innerHTML = logoIcon;
      button.style.background = themeColor;
      button.style.boxShadow = `0 4px 24px ${themeColor}59`;
    }
  }
  
  function destroy() {
    window.removeEventListener('message', handleMessage);
    if (container) {
      container.remove();
      container = null;
      iframe = null;
    }
    if (button) {
      button.remove();
      button = null;
    }
    isOpen = false;
  }
  
  // Function to reinitialize with new config
  function reinit(newConfig: { workspaceId?: string; position?: 'bottom-right' | 'bottom-left'; themeColor?: string }) {
    // Destroy existing widget
    destroy();
    
    // Update config
    if (newConfig.workspaceId) {
      workspaceId = newConfig.workspaceId;
    }
    if (newConfig.position) {
      position = newConfig.position;
    }
    if (newConfig.themeColor) {
      themeColor = newConfig.themeColor;
    }
    
    // Reinitialize
    init();
  }
  
  // Expose API to global scope
  (window as any).VeloraWidget = {
    init: reinit,
    show,
    hide,
    destroy
  };
  
  // Auto-initialize
  init();
})();
