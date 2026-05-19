package com.samulnori.bbaekkom.domain.character.service;

import com.samulnori.bbaekkom.common.dto.PageResponse;
import com.samulnori.bbaekkom.common.exception.BbaekkomException;
import com.samulnori.bbaekkom.common.exception.ErrorCode;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import com.samulnori.bbaekkom.domain.character.dto.request.CharacterNameUpdateRequest;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterDetailResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterListResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterNameUpdateResponse;
import com.samulnori.bbaekkom.domain.character.dto.response.CharacterSummaryResponse;
import com.samulnori.bbaekkom.domain.character.entity.Character;
import com.samulnori.bbaekkom.domain.character.repository.CharacterRepository;
import com.samulnori.bbaekkom.common.util.OwnershipValidator;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
@Transactional(readOnly = true)
public class CharacterService {

    private final CharacterRepository characterRepository;
    private final OwnershipValidator ownershipValidator;

    /**
     * 특정 프로필에서 가장 최근에 대화한 캐릭터를 조회합니다.
     *
     * @param profileId 프로필 ID
     * @return 가장 최근에 대화한 캐릭터 상세 정보
     * @throws BbaekkomException 캐릭터가 하나도 존재하지 않는 경우
     */
    public CharacterDetailResponse getRecentCharacter(Long userId, Long profileId) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        return characterRepository.findFirstByProfileIdAndLastChatAtIsNotNullOrderByLastChatAtDesc(profileId)
                .map(CharacterDetailResponse::from)
                .orElse(null);
    }

    /**
     * 특정 프로필의 캐릭터 목록을 페이징하여 조회합니다.
     *
     * @param profileId 조회할 프로필 ID
     * @param pageable 페이징 정보 (page, size, sort)
     * @return 페이징 처리된 캐릭터 목록 응답 (PageResponse 활용)
     */
    public PageResponse<CharacterSummaryResponse> getCharacterList(Long userId, Long profileId, Pageable pageable) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        Page<Character> characterPage = characterRepository.findAllByProfileIdCustomSort(profileId, pageable);
        
        // 도메인 유틸리티 클래스를 통해 공통 PageResponse 생성
        return CharacterListResponse.from(characterPage);
    }

    /**
     * 캐릭터 상세 정보를 조회합니다.
     *
     * @param profileId 프로필 ID
     * @param characterId 조회할 캐릭터 ID
     * @return 캐릭터 상세 정보
     * @throws BbaekkomException 캐릭터를 찾을 수 없거나 권한이 없는 경우
     */
    public CharacterDetailResponse getCharacterDetail(Long userId, Long profileId, Long characterId) {
        Character character = findCharacterByIdAndValidateOwnership(userId, profileId, characterId);
        return CharacterDetailResponse.from(character);
    }

    /**
     * 캐릭터를 삭제합니다.
     *
     * @param profileId 프로필 ID
     * @param characterId 삭제할 캐릭터 ID
     * @throws BbaekkomException 캐릭터를 찾을 수 없거나 권한이 없는 경우
     */
    @Transactional
    public void deleteCharacter(Long userId, Long profileId, Long characterId) {
        Character character = findCharacterByIdAndValidateOwnership(userId, profileId, characterId);
        characterRepository.delete(character);
    }

    @Transactional
    public CharacterNameUpdateResponse updateCharacterName(
            Long userId,
            Long profileId,
            Long characterId,
            CharacterNameUpdateRequest request) {

        ownershipValidator.validateProfileOwner(profileId, userId);

        Character character = characterRepository.findByIdWithProfile(characterId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.CHARACTER_NOT_FOUND));

        if (!character.getProfile().getId().equals(profileId)) {
            throw new BbaekkomException(ErrorCode.FORBIDDEN);
        }

        character.updateCharacterName(request.getCharacterName().trim());

        return CharacterNameUpdateResponse.from(character);
    }

    /**
     * 캐릭터 ID로 캐릭터를 조회하고, 요청한 프로필의 소유인지 검증합니다.
     * 내부 공통 로직으로 활용합니다.
     *
     * @param profileId 프로필 ID
     * @param characterId 캐릭터 ID
     * @return 검증된 캐릭터 엔티티
     * @throws BbaekkomException 캐릭터가 없거나 권한이 없는 경우
     */
    private Character findCharacterByIdAndValidateOwnership(Long userId, Long profileId, Long characterId) {
        ownershipValidator.validateProfileOwner(profileId, userId);

        Character character = characterRepository.findByIdWithProfile(characterId)
                .orElseThrow(() -> new BbaekkomException(ErrorCode.CHARACTER_NOT_FOUND));

        if (!character.getProfile().getId().equals(profileId)) {
            throw new BbaekkomException(ErrorCode.FORBIDDEN);
        }

        return character;
    }
}
