package com.debank.rabbymobile

import android.content.Context
import android.util.Log
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.modules.websocket.WebSocketModule
import java.io.IOException
import java.net.InetSocketAddress
import java.net.Proxy
import java.net.ProxySelector
import java.net.SocketAddress
import java.net.URI
import java.util.Collections
import java.util.WeakHashMap
import java.util.concurrent.CopyOnWriteArrayList
import okhttp3.OkHttpClient
import okhttp3.WebSocket

data class NetworkProxyApplyResult(
  val applied: Boolean,
  val closedWebSockets: Int,
)

object NetworkProxyManager {
  const val TAG = "RabbyNetworkProxy"
  const val NETWORK_PROXY_STORAGE_KEY = "@RabbyNetworkProxyConfig"
  const val MMKV_ID = "mmkv.default"

  private val httpClients = CopyOnWriteArrayList<OkHttpClient>()
  private val trackedWebSocketModules: MutableSet<WebSocketModule> =
    Collections.synchronizedSet(
      Collections.newSetFromMap(WeakHashMap<WebSocketModule, Boolean>())
    )

  @Volatile
  private var currentConfig: NetworkProxyConfig = NetworkProxyConfig.DEFAULT

  @Volatile
  private var configGeneration: Long = 0

  @Volatile
  private var initialized = false

  @Volatile
  private var appContext: Context? = null

  @Volatile
  private var reactContext: ReactApplicationContext? = null

  val isSupportedBuild: Boolean
    get() = BuildConfig.NETWORK_PROXY_RULES_ENABLED &&
      isNetworkProxySupportedBuildType(BuildConfig.BUILD_TYPE)

  val config: NetworkProxyConfig
    get() = currentConfig

  val generation: Long
    get() = configGeneration

  val httpProxySelector: ProxySelector =
    object : ProxySelector() {
      override fun select(uri: URI?): List<Proxy> {
        return selectForUri(uri, websocket = false)
      }

      override fun connectFailed(
        uri: URI?,
        sa: SocketAddress?,
        ioe: IOException?,
      ) {
        try {
          ProxySelector.getDefault()?.connectFailed(uri, sa, ioe)
        } catch (_: Throwable) {
          // Keep the app's network stack resilient when the system selector
          // is unavailable or throws during shutdown.
        }
      }
    }

  val webSocketProxySelector: ProxySelector =
    object : ProxySelector() {
      override fun select(uri: URI?): List<Proxy> {
        return selectForUri(uri, websocket = true)
      }

      override fun connectFailed(
        uri: URI?,
        sa: SocketAddress?,
        ioe: IOException?,
      ) {
        try {
          ProxySelector.getDefault()?.connectFailed(uri, sa, ioe)
        } catch (_: Throwable) {
          // no-op
        }
      }
    }

  fun initialize(context: Context) {
    if (!isSupportedBuild || initialized) return
    initialized = true
    appContext = context.applicationContext

    // Read persisted rules before React Native creates its first HTTP client.
    reloadFromMMKVInternal(closeWebSockets = false)

    WebSocketModule.setCustomClientBuilder { builder ->
      builder.proxySelector(webSocketProxySelector)
    }
  }

  fun registerHttpClient(client: OkHttpClient) {
    if (!isSupportedBuild) return
    httpClients.addIfAbsent(client)
  }

  fun attachReactContext(context: ReactApplicationContext) {
    reactContext = context
    if (isSupportedBuild) {
      try {
        context.getNativeModule(WebSocketModule::class.java)?.let {
          registerWebSocketModule(it)
        }
      } catch (error: Throwable) {
        Log.w(TAG, "Failed to resolve main WebSocket module", error)
      }
    }
  }

  fun registerWebSocketModule(module: WebSocketModule) {
    if (!isSupportedBuild) return
    trackedWebSocketModules.add(module)
  }

  fun applyConfigJsonFromJs(json: String?): NetworkProxyApplyResult {
    if (!isSupportedBuild) {
      return NetworkProxyApplyResult(applied = false, closedWebSockets = 0)
    }
    val parsed = NetworkProxyConfig.parse(json)
      ?: return NetworkProxyApplyResult(applied = false, closedWebSockets = 0)
    return applyConfig(parsed, closeWebSockets = true)
  }

  fun reloadFromMMKV(): NetworkProxyApplyResult {
    if (!isSupportedBuild) {
      return NetworkProxyApplyResult(applied = false, closedWebSockets = 0)
    }
    return reloadFromMMKVInternal(closeWebSockets = false)
  }

  private fun reloadFromMMKVInternal(
    closeWebSockets: Boolean,
  ): NetworkProxyApplyResult {
    val context = appContext
      ?: return NetworkProxyApplyResult(applied = false, closedWebSockets = 0)
    val raw = RabbyMmkvReader.readString(
      context,
      MMKV_ID,
      NETWORK_PROXY_STORAGE_KEY,
    )
    if (raw.isNullOrBlank()) {
      applyConfig(NetworkProxyConfig.DEFAULT, closeWebSockets = false)
      return NetworkProxyApplyResult(applied = true, closedWebSockets = 0)
    }

    val parsed = NetworkProxyConfig.parse(raw)
      ?: return NetworkProxyApplyResult(applied = false, closedWebSockets = 0)
    return applyConfig(parsed, closeWebSockets)
  }

  @Synchronized
  private fun applyConfig(
    config: NetworkProxyConfig,
    closeWebSockets: Boolean,
  ): NetworkProxyApplyResult {
    val changed = currentConfig != config
    currentConfig = config

    if (changed) {
      configGeneration += 1
      evictHttpConnectionPools()
    }

    val closedWebSockets = if (closeWebSockets && changed) {
      closeAllActiveWebSockets()
    } else {
      0
    }

    Log.i(
      TAG,
      "Applied enabled=${config.enabled} rules=${config.rules.size} changed=$changed closedWebSockets=$closedWebSockets",
    )
    return NetworkProxyApplyResult(
      applied = config.isValid,
      closedWebSockets = closedWebSockets,
    )
  }

  private fun evictHttpConnectionPools() {
    httpClients.forEach { client ->
      try {
        client.connectionPool.evictAll()
      } catch (_: Throwable) {
        // best-effort cleanup
      }
    }
  }

  private fun closeAllActiveWebSockets(): Int {
    val modules = mutableListOf<WebSocketModule>()
    modules.addAll(trackedWebSocketModules.toList())
    try {
      reactContext?.getNativeModule(WebSocketModule::class.java)?.let {
        modules.add(it)
      }
    } catch (error: Throwable) {
      Log.w(TAG, "Failed to resolve main WebSocket module", error)
    }

    var closed = 0
    for (module in modules.distinct()) {
      closed += closeWebSocketsInModule(module)
    }
    return closed
  }

  private fun closeWebSocketsInModule(module: WebSocketModule): Int {
    return try {
      val field = WebSocketModule::class.java.getDeclaredField(
        "webSocketConnections"
      )
      field.isAccessible = true
      val connections = field.get(module) as? Map<*, *> ?: return 0
      var closed = 0
      for (socket in connections.values.filterIsInstance<WebSocket>()) {
        try {
          if (socket.close(1001, "Proxy settings changed")) {
            closed += 1
          }
        } catch (error: Throwable) {
          Log.w(TAG, "Failed to close an active WebSocket", error)
        }
      }
      closed
    } catch (error: Throwable) {
      Log.w(TAG, "Failed to read WebSocket module connections", error)
      0
    }
  }

  private fun selectForUri(
    uri: URI?,
    websocket: Boolean,
  ): List<Proxy> {
    if (uri == null) return listOf(Proxy.NO_PROXY)
    val host = uri.host
    val linkType = linkTypeForScheme(uri.scheme, websocket)
    if (host.isNullOrBlank() || linkType == null) {
      return selectFromSystem(uri)
    }

    val configSnapshot = currentConfig
    return when (configSnapshot.resolveRoute(linkType, host)) {
      NetworkProxyRoute.DISABLED -> selectFromSystem(uri)
      NetworkProxyRoute.DIRECT -> listOf(Proxy.NO_PROXY)
      NetworkProxyRoute.PROXY -> listOf(proxyFor(configSnapshot))
    }
  }

  private fun selectFromSystem(uri: URI): List<Proxy> {
    return try {
      ProxySelector.getDefault()?.select(uri)?.takeIf { it.isNotEmpty() }
        ?: listOf(Proxy.NO_PROXY)
    } catch (_: Throwable) {
      listOf(Proxy.NO_PROXY)
    }
  }

  private fun proxyFor(config: NetworkProxyConfig): Proxy {
    val address = InetSocketAddress(config.host, config.port)
    val type = when (config.protocol) {
      NetworkProxyProtocol.HTTP -> Proxy.Type.HTTP
      NetworkProxyProtocol.SOCKS5 -> Proxy.Type.SOCKS
    }
    return Proxy(type, address)
  }

  private fun linkTypeForScheme(
    scheme: String?,
    websocket: Boolean,
  ): NetworkProxyLinkType? {
    val normalized = scheme?.lowercase() ?: return null
    return if (websocket) {
      when (normalized) {
        "ws", "http" -> NetworkProxyLinkType.WS
        "wss", "https" -> NetworkProxyLinkType.WSS
        else -> null
      }
    } else {
      when (normalized) {
        "http" -> NetworkProxyLinkType.HTTP
        "https" -> NetworkProxyLinkType.HTTPS
        else -> null
      }
    }
  }
}
