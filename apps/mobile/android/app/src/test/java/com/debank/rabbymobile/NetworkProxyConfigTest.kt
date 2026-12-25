package com.debank.rabbymobile

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class NetworkProxyConfigTest {
  @Test
  fun defaultsMatchTheDocumentedNonProductionDefaults() {
    val config = NetworkProxyConfig.DEFAULT
    assertFalse(config.enabled)
    assertTrue(config.defaultUseProxy)
    assertEquals(NetworkProxyProtocol.HTTP, config.protocol)
    assertEquals("127.0.0.1", config.host)
    assertEquals(7890, config.port)
    assertTrue(config.rules.isEmpty())
    assertTrue(config.isValid)
  }

  @Test
  fun disabledConfigDoesNotRouteAnyRequest() {
    val config = NetworkProxyConfig.DEFAULT
    assertEquals(
      NetworkProxyRoute.DISABLED,
      config.resolveRoute(NetworkProxyLinkType.HTTPS, "api.rabby.io"),
    )
  }

  @Test
  fun wildcardRulesMatchSubdomainsButNotApex() {
    val config = NetworkProxyConfig.DEFAULT.copy(
      enabled = true,
      rules = listOf(
        NetworkProxyRule(
          id = "wildcard",
          domain = "*.rabby.io",
          linkTypes = setOf(NetworkProxyLinkType.HTTPS),
          useProxy = false,
        ),
      ),
    )

    assertEquals(
      NetworkProxyRoute.DIRECT,
      config.resolveRoute(NetworkProxyLinkType.HTTPS, "api.rabby.io"),
    )
    assertEquals(
      NetworkProxyRoute.PROXY,
      config.resolveRoute(NetworkProxyLinkType.HTTPS, "rabby.io"),
    )
  }

  @Test
  fun firstMatchingRuleWinsAndLinkTypesAreRespected() {
    val config = NetworkProxyConfig.DEFAULT.copy(
      enabled = true,
      defaultUseProxy = false,
      rules = listOf(
        NetworkProxyRule(
          id = "direct-api",
          domain = "api.rabby.io",
          linkTypes = setOf(NetworkProxyLinkType.HTTPS),
          useProxy = false,
        ),
        NetworkProxyRule(
          id = "socket-wss",
          domain = "*.rabby.io",
          linkTypes = setOf(NetworkProxyLinkType.WSS),
          useProxy = true,
        ),
      ),
    )

    assertEquals(
      NetworkProxyRoute.DIRECT,
      config.resolveRoute(NetworkProxyLinkType.HTTPS, "api.rabby.io"),
    )
    assertEquals(
      NetworkProxyRoute.PROXY,
      config.resolveRoute(NetworkProxyLinkType.WSS, "socket.rabby.io"),
    )
    assertEquals(
      NetworkProxyRoute.DIRECT,
      config.resolveRoute(NetworkProxyLinkType.HTTP, "api.rabby.io"),
    )
  }

  @Test
  fun invalidEndpointDisablesRouting() {
    val config = NetworkProxyConfig.DEFAULT.copy(
      enabled = true,
      host = "2001:db8::1",
    )
    assertFalse(config.isValid)
    assertEquals(
      NetworkProxyRoute.DISABLED,
      config.resolveRoute(NetworkProxyLinkType.HTTPS, "api.rabby.io"),
    )
  }

  @Test
  fun onlyNonProductionBuildTypesEnableTheFeature() {
    assertTrue(isNetworkProxySupportedBuildType("debug"))
    assertTrue(isNetworkProxySupportedBuildType("regression"))
    assertTrue(isNetworkProxySupportedBuildType("signonly"))
    assertFalse(isNetworkProxySupportedBuildType("release"))
    assertFalse(isNetworkProxySupportedBuildType("releaseUnsigned"))
    assertFalse(isNetworkProxySupportedBuildType("hash"))
  }
}
