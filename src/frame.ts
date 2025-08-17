import { Platform } from "obsidian";
import { CustomFrameSettings, CustomFramesSettings, getId } from "./settings";

export class CustomFrame {
    private readonly settings: CustomFramesSettings;
    private readonly data: CustomFrameSettings;
    private frame: HTMLIFrameElement | any;

    constructor(settings: CustomFramesSettings, data: CustomFrameSettings) {
        this.settings = settings;
        this.data = data;
    }

    create(parent: HTMLElement, additionalStyle: string = undefined, urlSuffix: string = undefined): void {
        let style = `padding: ${this.settings.padding}px;`;
        if (additionalStyle) style += additionalStyle;
        if (Platform.isDesktopApp && !this.data.forceIframe) {
            let frameDoc = parent.doc;
            this.frame = frameDoc.createElement("webview");
            // @ts-ignore - share sessions with the built-in web viewer, see https://github.com/Ellpeck/ObsidianCustomFrames/issues/136#issuecomment-2584116803
            this.frame.partition = "persist:vault-" + app.appId;
            parent.appendChild(this.frame);
            this.frame.setAttribute("allowpopups", "");
            this.frame.addEventListener("dom-ready", () => {
                this.frame.setZoomFactor(this.data.zoomLevel);
                this.frame.insertCSS(this.data.customCss);
                this.frame.executeJavaScript(this.data.customJs);
            });
            this.frame.addEventListener("destroyed", () => {
                // recreate the webview if it was moved to a new window
                if (frameDoc != parent.doc) {
                    this.frame.detach();
                    this.create(parent, additionalStyle, urlSuffix);
                }
            });
            this.frame.addEventListener("new-window", (e: any) => {
                // Handle obsidian:// URI schemes
                const url = e.url;
                if (url.startsWith("obsidian://")) {
                    // Use Electron's shell to open the URI, which will delegate to the system
                    require("electron").shell.openExternal(url);
                    e.preventDefault();
                }
            });
        } else {
            this.frame = parent.doc.createElement("iframe");
            parent.appendChild(this.frame);
            this.frame.setAttribute("sandbox", "allow-forms allow-modals allow-popups allow-presentation allow-same-origin allow-scripts allow-top-navigation-by-user-activation allow-downloads");
            this.frame.setAttribute("allow", "encrypted-media; fullscreen; oversized-images; picture-in-picture; sync-xhr; geolocation;");
            style += `transform: scale(${this.data.zoomLevel}); transform-origin: 0 0;`;
            
            // Handle custom URI schemes in iframe by injecting a script
            this.frame.addEventListener("load", () => {
                try {
                    const iframeDoc = this.frame.contentDocument || this.frame.contentWindow.document;
                    if (iframeDoc) {
                        iframeDoc.addEventListener("click", (e: Event) => {
                            const target = e.target as HTMLElement;
                            if (target && target.tagName === "A") {
                                const link = target as HTMLAnchorElement;
                                const href = link.href;
                                if (href && href.startsWith("obsidian://")) {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    window.open(href, "_self");
                                }
                            }
                        });
                    }
                } catch (error) {
                    // Cross-origin restrictions may prevent access to iframe content
                    console.warn("Could not inject URI handler into iframe due to cross-origin restrictions");
                }
            });
        }
        this.frame.addClass("custom-frames-frame");
        this.frame.addClass(`custom-frames-${getId(this.data)}`);
        this.frame.setAttribute("style", style);

        let src = new URL(this.data.url);

        if (urlSuffix) {
            let suffix = new URL(urlSuffix, src.origin);

            suffix.searchParams.forEach((value, key) => {
                src.searchParams.set(key, value);
            });

            if (suffix.pathname !== "/") {
                src.pathname += suffix.pathname;
            }

            src.hash = suffix.hash || src.hash;
        }

        this.frame.setAttribute("src", src.toString());
    }

    refresh(): void {
        if (this.frame instanceof HTMLIFrameElement) {
            this.frame.contentWindow.location.reload();
        } else {
            this.frame.reload();
        }
    }

    return(): void {
        if (this.frame instanceof HTMLIFrameElement) {
            this.frame.contentWindow.open(this.data.url);
        } else {
            this.frame.loadURL(this.data.url);
        }
    }

    goBack(): void {
        if (this.frame instanceof HTMLIFrameElement) {
            this.frame.contentWindow.history.back();
        } else {
            this.frame.goBack();
        }
    }

    goForward(): void {
        if (this.frame instanceof HTMLIFrameElement) {
            this.frame.contentWindow.history.forward();
        } else {
            this.frame.goForward();
        }
    }

    toggleDevTools(): void {
        if (!(this.frame instanceof HTMLIFrameElement)) {
            if (!this.frame.isDevToolsOpened()) {
                this.frame.openDevTools();
            } else {
                this.frame.closeDevTools();
            }
        }
    }

    getCurrentUrl(): string {
        return this.frame instanceof HTMLIFrameElement ? this.frame.contentWindow.location.href : this.frame.getURL();
    }

    focus(): void {
        if (this.frame instanceof HTMLIFrameElement) {
            this.frame.contentWindow.focus();
        } else {
            this.frame.focus();
        }
    }
}
