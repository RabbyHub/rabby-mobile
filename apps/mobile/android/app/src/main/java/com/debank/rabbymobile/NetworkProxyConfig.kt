package com.debank.rabbymobile

import org.json.JSONObject

enum class NetworkProxyProtocol(val wireValue: String) {
  HTTP("http"),
  SOCKS5("socks5");

  companion object {
    fun fromWire(value: String?): NetworkProxyProtocol? {
      return entries.firstOrNull { it.wireValue == value?.trim()?.lowercase() }
    }
  }
}

enum class NetworkProxyLinkType(val wireValue: String) {
  HTTP("http"),
  HTTPS("https"),
  WS("ws"),
  WSS("wss");

  companion object {
    fun fromWire(value: String?): NetworkProxyLinkType? {
      return entries.firstOrNull { it.wireValue == value?.trim()?.lowercase() }
    }
  }
}

enum class NetworkProxyRoute {
  DISABLED,
  DIRECT,
  PROXY,
}

private val NETWORK_PROXY_SUPPORTED_BUILD_TYPES =
  setOf("debug", "regression", "signonly")

fun isNetworkProxySupportedBuildType(buildType: String): Boolean {
  return buildType in NETWORK_PROXY_SUPPORTED_BUILD_TYPES
}

data class NetworkProxyRule(
  val id: String,
  val domain: String,
  val linkTypes: Set<NetworkProxyLinkType>,
  val useProxy: Boolean,
)

data class NetworkProxyConfig(
  val enabled: Boolean,
  val defaultUseProxy: Boolean,
  val protocol: NetworkProxyProtocol,
  val host: String,
  val port: Int,
  val rules: List<NetworkProxyRule>,
) {
  val isValid: Boolean
    get() = isValidHost(host) && port in 1..65535

  fun resolveRoute(
    linkType: NetworkProxyLinkType,
    host: String,
  ): NetworkProxyRoute {
    if (!enabled || !isValid) {
      return NetworkProxyRoute.DISABLED
    }

    val normalizedHost = normalizeHost(host)
    val matchedRule = rules.firstOrNull { rule ->
      linkType in rule.linkTypes &&
        matchDomain(rule.domain, normalizedHost)
    }
    val useProxy = matchedRule?.useProxy ?: defaultUseProxy
    return if (useProxy) NetworkProxyRoute.PROXY else NetworkProxyRoute.DIRECT
  }

  companion object {
    const val DEFAULT_HOST = "127.0.0.1"
    const val DEFAULT_PORT = 7890

    val DEFAULT = NetworkProxyConfig(
      enabled = false,
      defaultUseProxy = true,
      protocol = NetworkProxyProtocol.HTTP,
      host = DEFAULT_HOST,
      port = DEFAULT_PORT,
      rules = emptyList(),
    )

    fun parse(json: String?): NetworkProxyConfig? {
      if (json.isNullOrBlank()) return null
      return try {
        val root = JSONObject(json)
        val state = root.optJSONObject("state") ?: root
        parseState(state)
      } catch (_: Throwable) {
        null
      }
    }

    private fun parseState(state: JSONObject): NetworkProxyConfig? {
      val protocol = NetworkProxyProtocol.fromWire(
        state.optString("protocol", NetworkProxyProtocol.HTTP.wireValue)
      ) ?: return null
      val host = normalizeHost(
        state.optString("host", DEFAULT_HOST)
      )
      if (!isValidHost(host)) return null

      val rawPort = state.opt("port")
      val port = when (rawPort) {
        is Number -> rawPort.toInt()
        is String -> rawPort.trim().toIntOrNull()
        else -> null
      } ?: return null
      if (port !in 1..65535) return null

      val rules = mutableListOf<NetworkProxyRule>()
      val rawRules = state.optJSONArray("rules")
      if (rawRules != null) {
        val usedIds = mutableSetOf<String>()
        for (index in 0 until rawRules.length()) {
          val rawRule = rawRules.optJSONObject(index) ?: continue
          val domain = normalizeHost(rawRule.optString("domain", ""))
          if (!isValidDomainPattern(domain)) continue

          val rawLinkTypes = rawRule.optJSONArray("linkTypes")
          val linkTypes = mutableSetOf<NetworkProxyLinkType>()
          if (rawLinkTypes != null) {
            for (typeIndex in 0 until rawLinkTypes.length()) {
              NetworkProxyLinkType.fromWire(rawLinkTypes.optString(typeIndex))
                ?.let(linkTypes::add)
            }
          }
          if (linkTypes.isEmpty()) continue

          var id = rawRule.optString("id", "").trim()
          if (id.isEmpty()) id = "rule-${index + 1}"
          if (usedIds.contains(id)) {
            var suffix = 2
            while (usedIds.contains("$id-$suffix")) suffix++
            id = "$id-$suffix"
          }
          usedIds.add(id)

          rules.add(
            NetworkProxyRule(
              id = id,
              domain = domain,
              linkTypes = linkTypes,
              useProxy = rawRule.optBoolean("useProxy", true),
            )
          )
        }
      }

      return NetworkProxyConfig(
        enabled = state.optBoolean("enabled", false),
        defaultUseProxy = state.optBoolean("defaultUseProxy", true),
        protocol = protocol,
        host = host,
        port = port,
        rules = rules,
      )
    }
  }
}

fun normalizeHost(value: String): String {
  return value.trim().lowercase().removeSuffix(".")
}

fun isValidHost(value: String): Boolean {
  val host = normalizeHost(value)
  if (host.isEmpty() || host.length > 253) return false
  if (
    host.contains(':') ||
    host.contains('/') ||
    host.contains("://") ||
    host.any { it.isWhitespace() }
  ) {
    return false
  }
  if (isValidIPv4(host)) return true
  if (host.all { it.isDigit() || it == '.' }) return false
  return isValidHostname(host)
}

fun isValidDomainPattern(value: String): Boolean {
  val domain = normalizeHost(value)
  if (domain.isEmpty()) return false
  if (domain.startsWith("*.")) {
    val suffix = domain.substring(2)
    if (suffix.isEmpty() || suffix.contains('*')) return false
    if (!suffix.contains('.') || isValidIPv4(suffix)) return false
    return isValidHost(suffix)
  }
  if (domain.contains('*')) return false
  return isValidHost(domain)
}

fun matchDomain(domainPattern: String, host: String): Boolean {
  val pattern = normalizeHost(domainPattern)
  val normalizedHost = normalizeHost(host)
  if (pattern.isEmpty() || normalizedHost.isEmpty()) return false

  if (pattern.startsWith("*.")) {
    val suffix = pattern.substring(1) // ".example.com"
    return normalizedHost.length > suffix.length &&
      normalizedHost.endsWith(suffix)
  }
  return normalizedHost == pattern
}

private fun isValidIPv4(host: String): Boolean {
  val parts = host.split('.')
  if (parts.size != 4) return false
  return parts.all { part ->
    if (part.isEmpty() || part.length > 3 || !part.all(Char::isDigit)) {
      return@all false
    }
    val value = part.toIntOrNull() ?: return@all false
    value in 0..255
  }
}

private fun isValidHostname(host: String): Boolean {
  if (host.isEmpty() || host.length > 253) return false
  val labelRegex = Regex("^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$")
  return host.split('.').all { label ->
    label.isNotEmpty() &&
      label.length <= 63 &&
      labelRegex.matches(label)
  }
}
